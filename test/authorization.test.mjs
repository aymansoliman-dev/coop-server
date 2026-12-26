import assert from "node:assert/strict";
import { afterEach, mock, test } from "node:test";

process.env.DATABASE_URL ||= "postgresql://test:test@127.0.0.1:5432/test";
process.env.JWT_SECRET ||= "test-secret";

const { default: pool } = await import("../src/db/pool.ts");
const { signup } = await import("../src/handlers/auth/signup.ts");
const { getProfile } = await import("../src/handlers/users/get-profile.ts");
const { postCollaborationRequest } =
  await import("../src/handlers/collaboration-requests/post-collaboration-request.ts");
const { getReceivedCollaborationRequests } =
  await import("../src/handlers/collaboration-requests/get-received-collaboration-requests.ts");
const { patchCollaborationRequest } =
  await import("../src/handlers/collaboration-requests/patch-collaboration-request.ts");
const { getProject } = await import("../src/handlers/projects/detail.ts");
const { updateProject } = await import("../src/handlers/projects/update.ts");
const { deleteProject } = await import("../src/handlers/projects/delete.ts");
const { getProjectCollaborators } =
  await import("../src/handlers/projects/collaborators.ts");
const { kickCollaborator } =
  await import("../src/handlers/collaborators/kick-collaborator.ts");
const { getProjectTasks } = await import("../src/handlers/projects/tasks.ts");
const { getProjectAssets } = await import("../src/handlers/projects/assets.ts");
const { getProjectStack, addStackToProject } =
  await import("../src/handlers/projects/stack.ts");
const { postTask } = await import("../src/handlers/projects/post-task.ts");
const { deleteTask } = await import("../src/handlers/tasks/delete.ts");
const { updateTask } = await import("../src/handlers/tasks/update.ts");

const projectId = "project-1";
const userId = "user-1";
const otherUserId = "user-2";

test("private profiles reveal country and role but not full profile data", async () => {
  const targetId = "11111111-1111-4111-8111-111111111111";
  const viewerId = "22222222-2222-4222-8222-222222222222";
  mock.method(pool, "query", async () => ({
    rows: [
      {
        id: targetId,
        name: "Private User",
        username: "private-user",
        avatar: null,
        country: "Egypt",
        role: "Backend Developer",
        private: true,
        bio: "Private bio",
        score: 100,
        email: "private@example.test",
      },
    ],
  }));
  const response = makeResponse();

  await getProfile(
    { params: { id: targetId }, user: { id: viewerId } },
    response,
    assert.fail,
  );

  assert.deepEqual(response.body, {
    id: targetId,
    name: "Private User",
    username: "private-user",
    avatar: null,
    country: "Egypt",
    role: "Backend Developer",
    private: true,
  });
});

function makeResponse() {
  return {
    statusCode: undefined,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
    cookie(name, value) {
      this.cookieName = name;
      this.cookieValue = value;
      return this;
    },
    end() {
      return this;
    },
  };
}

test("signup generates an available username from the name", async () => {
  const attemptedUsernames = [];
  mock.method(pool, "query", async (query, values) => {
    if (query.includes("SELECT id") && query.includes("FROM users")) {
      return { rows: [] };
    }
    if (query.includes("INSERT INTO users")) {
      assert.match(query, /ON CONFLICT ON CONSTRAINT users_username_key DO NOTHING/);
      assert.doesNotMatch(query, /email_verified|email_verification/);
      attemptedUsernames.push(values[1]);

      if (attemptedUsernames.length === 1) return { rows: [] };
      return {
        rows: [
          {
            id: userId,
            name: values[0],
            username: values[1],
            email: values[2],
            password_hash: "hashed-password",
            private_id: "private-id",
          },
        ],
      };
    }
    throw new Error(`Unexpected query: ${query}`);
  });
  const response = makeResponse();

  await signup(
    {
      body: {
        name: "Ayman Soliman",
        email: "ayman@example.test",
        password: "password123",
      },
    },
    response,
    assert.fail,
  );

  assert.equal(response.statusCode, 201);
  assert.deepEqual(attemptedUsernames, ["aymansoliman", "ayman_soliman"]);
  assert.equal(response.body.email, "ayman@example.test");
  assert.equal(response.cookieName, "token");
  assert.ok(response.cookieValue);
  assert.equal(response.body.password_hash, undefined);
  assert.equal(response.body.private_id, undefined);
});

test("received collaboration requests include only pending request details without project stacks", async () => {
  const targetId = "11111111-1111-4111-8111-111111111111";
  const rows = [
    { id: "request-1", project_id: "project-1", status: "pending" },
  ];
  let queryText = "";
  let queryValues = [];
  mock.method(pool, "query", async (query, values) => {
    queryText = query;
    queryValues = values;
    return { rows };
  });

  const response = makeResponse();

  await getReceivedCollaborationRequests(
    { user: { id: targetId } },
    response,
    assert.fail,
  );

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, rows);
  assert.match(queryText, /cr\.status = 'pending'/);
  assert.equal(queryText.includes("projects_stacks"), false);
  assert.deepEqual(queryValues, [targetId]);
});

test("sent collaboration requests return the created request", async () => {
  const targetId = "11111111-1111-4111-8111-111111111111";
  mock.method(pool, "query", async (query) => {
    if (query.includes("SELECT EXISTS")) {
      return { rows: [{ is_owner: true }] };
    }
    return {
      rows: [
        {
          id: "request-1",
          project_id: projectId,
          status: "pending",
          created_at: "2025-01-01T00:00:00.000Z",
        },
      ],
    };
  });
  const response = makeResponse();

  await postCollaborationRequest(
    {
      body: { projectId, targetId },
      user: { id: userId },
    },
    response,
    assert.fail,
  );

  assert.equal(response.statusCode, 201);
  assert.deepEqual(response.body, {
    id: "request-1",
    project_id: projectId,
    status: "pending",
    created_at: "2025-01-01T00:00:00.000Z",
  });
});

test("collaboration request recipients can accept a pending request", async () => {
  const targetId = "11111111-1111-4111-8111-111111111111";
  const requestId = "22222222-2222-4222-8222-222222222222";
  const projectId = "33333333-3333-4333-8333-333333333333";
  const queries = [];
  let released = false;
  mock.method(pool, "connect", async () => ({
    query: async (query, values) => {
      queries.push({ query, values });
      if (query.includes("UPDATE collaboration_requests")) {
        return { rows: [{ id: requestId, project_id: projectId }] };
      }
      return { rows: [] };
    },
    release() {
      released = true;
    },
  }));
  const response = makeResponse();

  await patchCollaborationRequest(
    {
      body: { requestId, status: "accepted" },
      user: { id: targetId },
    },
    response,
    assert.fail,
  );

  assert.equal(response.statusCode, 204);
  assert.equal(response.body, undefined);
  assert.deepEqual(queries[1].values, ["accepted", requestId, targetId]);
  assert.match(queries[1].query, /target_id = \$3 AND status = 'pending'/);
  assert.match(
    queries[2].query,
    /INSERT INTO projects_collaborators \(project_id, user_id, role\)/,
  );
  assert.match(queries[2].query, /'collaborator'/);
  assert.deepEqual(queries[2].values, [projectId, targetId]);
  assert.match(queries[3].query, /COMMIT/);
  assert.equal(released, true);
});

test("collaboration request updates reject invalid statuses", async () => {
  const query = mock.method(pool, "query", async () => ({ rows: [] }));
  const response = makeResponse();

  await patchCollaborationRequest(
    {
      body: {
        requestId: "22222222-2222-4222-8222-222222222222",
        status: "pending",
      },
      user: { id: "11111111-1111-4111-8111-111111111111" },
    },
    response,
    assert.fail,
  );

  assert.equal(response.statusCode, 400);
  assert.deepEqual(response.body, { error: "Invalid request status" });
  assert.equal(query.mock.callCount(), 0);
});

test("collaboration request updates cannot change requests for another recipient", async () => {
  const queries = [];
  mock.method(pool, "connect", async () => ({
    query: async (query) => {
      queries.push(query);
      return { rows: [] };
    },
    release() {},
  }));
  const response = makeResponse();

  await patchCollaborationRequest(
    {
      body: {
        requestId: "22222222-2222-4222-8222-222222222222",
        status: "rejected",
      },
      user: { id: "11111111-1111-4111-8111-111111111111" },
    },
    response,
    assert.fail,
  );

  assert.equal(response.statusCode, 404);
  assert.deepEqual(response.body, {
    error: "Collaboration request not found",
  });
  assert.equal(
    queries.some((query) =>
      query.includes("INSERT INTO projects_collaborators"),
    ),
    false,
  );
  assert.match(queries[2], /ROLLBACK/);
});

test("rejecting a collaboration request does not add a project collaborator", async () => {
  const targetId = "11111111-1111-4111-8111-111111111111";
  const requestId = "22222222-2222-4222-8222-222222222222";
  const queries = [];
  mock.method(pool, "connect", async () => ({
    query: async (query) => {
      queries.push(query);
      if (query.includes("UPDATE collaboration_requests")) {
        return {
          rows: [
            {
              id: requestId,
              project_id: "33333333-3333-4333-8333-333333333333",
            },
          ],
        };
      }
      return { rows: [] };
    },
    release() {},
  }));
  const response = makeResponse();

  await patchCollaborationRequest(
    {
      body: { requestId, status: "rejected" },
      user: { id: targetId },
    },
    response,
    assert.fail,
  );

  assert.equal(response.statusCode, 204);
  assert.equal(response.body, undefined);
  assert.equal(
    queries.some((query) =>
      query.includes("INSERT INTO projects_collaborators"),
    ),
    false,
  );
  assert.match(queries[2], /COMMIT/);
});

function projectAccess(
  user,
  {
    owner = false,
    collaborator = false,
    pendingInvite = false,
    collaborationRequestId = null,
    private: isPrivate = true,
  } = {},
) {
  return {
    rows: [
      {
        private: isPrivate,
        public: !isPrivate,
        is_owner: owner,
        is_collaborator: collaborator,
        is_pending_invite: pendingInvite,
        collaboration_request_id: collaborationRequestId,
      },
    ],
  };
}

function mockProjectAccess(
  accessByUser,
  extraQuery = async (query) => {
    if (query.includes("pc.role = 'owner'")) {
      return {
        rows: [
          {
            id: otherUserId,
            name: "Project owner",
            country: "Egypt",
            role: "owner",
            avatar: null,
          },
        ],
      };
    }
    return { rows: [] };
  },
) {
  mock.method(pool, "query", async (query, values = []) => {
    if (query.includes("FROM projects p")) {
      return accessByUser[values[1]] ?? { rows: [] };
    }
    return extraQuery(query, values);
  });
}

afterEach(() => mock.restoreAll());

test("project updates return the updated project for cache updates", async () => {
  const updatedProject = { id: projectId, name: "Updated project" };
  mockProjectAccess(
    { [userId]: projectAccess(userId, { owner: true }) },
    async (query) =>
      query.includes("UPDATE projects")
        ? { rows: [updatedProject], rowCount: 1 }
        : { rows: [] },
  );
  const response = makeResponse();

  await updateProject(
    {
      params: { id: projectId },
      body: { name: updatedProject.name },
      user: { id: userId },
    },
    response,
    assert.fail,
  );

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body.project, updatedProject);
});

test("only a project owner can remove a collaborator", async () => {
  const queries = [];
  mock.method(pool, "query", async (query, values = []) => {
    queries.push({ query, values });
    if (query.includes("SELECT owner_id")) {
      return { rows: [{ owner_id: userId }], rowCount: 1 };
    }
    return { rows: [{ user_id: otherUserId }], rowCount: 1 };
  });
  const response = makeResponse();

  await kickCollaborator(
    {
      params: { id: projectId, collaboratorId: otherUserId },
      user: { id: userId },
    },
    response,
    assert.fail,
  );

  assert.equal(response.statusCode, 204);
  assert.deepEqual(queries[1].values, [projectId, otherUserId, userId]);
  assert.match(queries[1].query, /p\.owner_id = \$3/);
  assert.match(queries[1].query, /pc\.role = 'collaborator'/);
});

test("non-owners cannot remove collaborators", async () => {
  const queries = [];
  mock.method(pool, "query", async (query, values = []) => {
    queries.push({ query, values });
    return { rows: [{ owner_id: otherUserId }], rowCount: 1 };
  });
  const response = makeResponse();

  await kickCollaborator(
    {
      params: { id: projectId, collaboratorId: otherUserId },
      user: { id: userId },
    },
    response,
    assert.fail,
  );

  assert.equal(response.statusCode, 403);
  assert.equal(queries.length, 1);
});

test("project owners cannot remove themselves", async () => {
  const queries = [];
  mock.method(pool, "query", async (query, values = []) => {
    queries.push({ query, values });
    return { rows: [{ owner_id: userId }], rowCount: 1 };
  });
  const response = makeResponse();

  await kickCollaborator(
    {
      params: { id: projectId, collaboratorId: userId },
      user: { id: userId },
    },
    response,
    assert.fail,
  );

  assert.equal(response.statusCode, 403);
  assert.deepEqual(response.body, {
    error: "Project owners cannot remove themselves",
  });
  assert.equal(queries.length, 1);
});

test("task creation rejects users who are not project owners or members", async () => {
  mockProjectAccess({
    [userId]: projectAccess(userId),
  });
  const connect = mock.method(pool, "connect", async () => {
    throw new Error("Should not connect for an unauthorized user");
  });
  const response = makeResponse();

  await postTask(
    {
      params: { id: projectId },
      body: { title: "Task", priority: "medium" },
      user: { id: userId },
    },
    response,
    assert.fail,
  );

  assert.equal(response.statusCode, 403);
  assert.deepEqual(response.body, { error: "Forbidden" });
  assert.equal(connect.mock.callCount(), 0);
});

test("task creation rejects an assignee outside the project", async () => {
  mockProjectAccess({
    [userId]: projectAccess(userId, { owner: true }),
    [otherUserId]: projectAccess(otherUserId),
  });
  const connect = mock.method(pool, "connect", async () => {
    throw new Error("Should not connect for an invalid assignee");
  });
  const response = makeResponse();

  await postTask(
    {
      params: { id: projectId },
      body: { title: "Task", priority: "medium", assignee: otherUserId },
      user: { id: userId },
    },
    response,
    assert.fail,
  );

  assert.equal(response.statusCode, 400);
  assert.deepEqual(response.body, {
    error: "Assignee must be a project member",
  });
  assert.equal(connect.mock.callCount(), 0);
});

test("project owners can create tasks assigned to another project member", async () => {
  mockProjectAccess({
    [userId]: projectAccess(userId, { owner: true }),
    [otherUserId]: projectAccess(otherUserId, { collaborator: true }),
  });
  const queries = [];
  mock.method(pool, "connect", async () => ({
    query: async (query) => {
      queries.push(query);
      if (query.includes("INSERT INTO tasks")) {
        return { rows: [{ id: "task-1", title: "Task" }] };
      }
      return { rows: [] };
    },
    release() {},
  }));
  const response = makeResponse();

  await postTask(
    {
      params: { id: projectId },
      body: { title: "Task", priority: "medium", assignee: otherUserId },
      user: { id: userId },
    },
    response,
    assert.fail,
  );

  assert.equal(response.statusCode, 201);
  assert.equal(
    queries.some((query) => query.includes("INSERT INTO tasks")),
    true,
  );
  assert.deepEqual(response.body, {
    id: "task-1",
    title: "Task",
    stack: [],
  });
});

test("project collaborators cannot create tasks", async () => {
  mockProjectAccess({
    [userId]: projectAccess(userId, { collaborator: true }),
  });
  const connect = mock.method(pool, "connect", async () => {
    throw new Error("Collaborators must not be able to create tasks");
  });
  const response = makeResponse();

  await postTask(
    {
      params: { id: projectId },
      body: { title: "Task", priority: "medium" },
      user: { id: userId },
    },
    response,
    assert.fail,
  );

  assert.equal(response.statusCode, 403);
  assert.deepEqual(response.body, { error: "Forbidden" });
  assert.equal(connect.mock.callCount(), 0);
});

test("task deletion rejects users without access to its project", async () => {
  mockProjectAccess(
    {
      [userId]: projectAccess(userId),
    },
    async (query) => {
      if (query.includes("SELECT project_id FROM tasks")) {
        return { rows: [{ project_id: projectId }] };
      }
      throw new Error(`Unexpected query: ${query}`);
    },
  );
  const response = makeResponse();

  await deleteTask(
    { params: { taskId: "task-1" }, user: { id: userId } },
    response,
    assert.fail,
  );

  assert.equal(response.statusCode, 403);
  assert.deepEqual(response.body, { error: "Forbidden" });
});

test("project collaborators cannot delete tasks", async () => {
  mockProjectAccess(
    {
      [userId]: projectAccess(userId, { collaborator: true }),
    },
    async (query) => {
      if (query.includes("SELECT project_id FROM tasks")) {
        return { rows: [{ project_id: projectId }] };
      }
      throw new Error("Collaborators must not be able to delete tasks");
    },
  );
  const response = makeResponse();

  await deleteTask(
    { params: { taskId: "task-1" }, user: { id: userId } },
    response,
    assert.fail,
  );

  assert.equal(response.statusCode, 403);
  assert.deepEqual(response.body, { error: "Forbidden" });
});

test("project owners can delete tasks in their project", async () => {
  mockProjectAccess(
    {
      [userId]: projectAccess(userId, { owner: true }),
    },
    async (query) => {
      if (query.includes("SELECT project_id FROM tasks")) {
        return { rows: [{ project_id: projectId }] };
      }
      if (query.includes("DELETE FROM tasks")) {
        return { rowCount: 1, rows: [{ id: "task-1" }] };
      }
      throw new Error(`Unexpected query: ${query}`);
    },
  );
  const response = makeResponse();

  await deleteTask(
    { params: { taskId: "task-1" }, user: { id: userId } },
    response,
    assert.fail,
  );

  assert.equal(response.statusCode, 204);
  assert.equal(response.body, undefined);
});

test("non-members cannot list tasks in a public project", async () => {
  mockProjectAccess(
    {
      [userId]: projectAccess(userId, { private: false }),
    },
    async () => {
      throw new Error("Task rows must not be read for a non-member");
    },
  );
  const response = makeResponse();

  await getProjectTasks(
    { params: { id: projectId }, user: { id: userId } },
    response,
    assert.fail,
  );

  assert.equal(response.statusCode, 403);
});

test("non-members cannot read project assets", async () => {
  mockProjectAccess(
    {
      [userId]: projectAccess(userId),
    },
    async () => {
      throw new Error("Assets must not be read for a non-member");
    },
  );
  const response = makeResponse();

  await getProjectAssets(
    { params: { id: projectId }, user: { id: userId } },
    response,
    assert.fail,
  );

  assert.equal(response.statusCode, 403);
});

test("non-members cannot read or change stacks in a project", async () => {
  mockProjectAccess(
    {
      [userId]: projectAccess(userId, { private: false }),
    },
    async () => {
      throw new Error("Project stacks must not be accessed for a non-member");
    },
  );
  const connect = mock.method(pool, "connect", async () => {
    throw new Error("Project stacks must not be changed for a non-member");
  });
  const readResponse = makeResponse();
  await getProjectStack(
    { params: { id: projectId }, user: { id: userId } },
    readResponse,
    assert.fail,
  );

  assert.equal(readResponse.statusCode, 403);

  const writeResponse = makeResponse();
  await addStackToProject(
    { params: { id: projectId }, body: [], user: { id: userId } },
    writeResponse,
    assert.fail,
  );

  assert.equal(writeResponse.statusCode, 403);
  assert.equal(connect.mock.callCount(), 0);
});

test("pending invitees receive only the project preview fields", async () => {
  const collaborationRequestId = "33333333-3333-4333-8333-333333333333";
  const project = {
    ...projectAccess(userId, {
      pendingInvite: true,
      collaborationRequestId,
    }).rows[0],
    id: projectId,
    name: "Private project",
    logo: "https://example.test/logo.png",
    statement: "Project preview",
    owner_id: otherUserId,
    created_at: "2026-01-01T00:00:00.000Z",
  };
  mockProjectAccess({
    [userId]: { rows: [project] },
  });
  const response = makeResponse();

  await getProject(
    { params: { id: projectId }, user: { id: userId } },
    response,
    assert.fail,
  );

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, {
    id: projectId,
    name: "Private project",
    logo: "https://example.test/logo.png",
    statement: "Project preview",
    owner: {
      id: otherUserId,
      name: "Project owner",
      country: "Egypt",
      role: "owner",
      avatar: null,
    },
    is_owner: false,
    is_collaborator: false,
    is_pending_invite: true,
    collaboration_request_id: collaborationRequestId,
  });
});

test("invitees to public projects receive the request ID for project actions", async () => {
  const collaborationRequestId = "33333333-3333-4333-8333-333333333333";
  const project = {
    ...projectAccess(userId, {
      pendingInvite: true,
      collaborationRequestId,
      private: false,
    }).rows[0],
    id: projectId,
    name: "Public project",
  };
  mockProjectAccess({
    [userId]: { rows: [project] },
  });
  const response = makeResponse();

  await getProject(
    { params: { id: projectId }, user: { id: userId } },
    response,
    assert.fail,
  );

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.is_pending_invite, true);
  assert.equal(response.body.collaboration_request_id, collaborationRequestId);
  assert.deepEqual(response.body.owner, {
    id: otherUserId,
    name: "Project owner",
    country: "Egypt",
    role: "owner",
    avatar: null,
  });
});

test("pending invitees can read project stacks", async () => {
  mockProjectAccess(
    {
      [userId]: projectAccess(userId, { pendingInvite: true }),
    },
    async (query) => {
      if (query.includes("FROM stacks s")) {
        return { rows: [{ id: "stack-1", name: "TypeScript" }] };
      }
      throw new Error(`Unexpected query: ${query}`);
    },
  );
  const response = makeResponse();

  await getProjectStack(
    { params: { id: projectId }, user: { id: userId } },
    response,
    assert.fail,
  );

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, [{ id: "stack-1", name: "TypeScript" }]);
});

test("non-members cannot list project collaborators", async () => {
  mockProjectAccess(
    {
      [userId]: projectAccess(userId, { private: false }),
    },
    async () => {
      throw new Error("Collaborators must not be read for a non-member");
    },
  );
  const response = makeResponse();

  await getProjectCollaborators(
    { params: { id: projectId }, user: { id: userId } },
    response,
    assert.fail,
  );

  assert.equal(response.statusCode, 403);
});

test("project collaborator lists return the owner first", async () => {
  let collaboratorsQuery = "";
  const collaborators = [
    {
      id: userId,
      name: "Project owner",
      user_role: "Owner",
      project_role: "owner",
    },
    {
      id: otherUserId,
      name: "Project collaborator",
      user_role: "Developer",
      project_role: "collaborator",
    },
  ];
  mockProjectAccess(
    {
      [userId]: projectAccess(userId, { owner: true }),
    },
    async (query) => {
      collaboratorsQuery = query;
      return { rows: collaborators };
    },
  );
  const response = makeResponse();

  await getProjectCollaborators(
    { params: { id: projectId }, user: { id: userId } },
    response,
    assert.fail,
  );

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, collaborators);
  assert.match(
    collaboratorsQuery,
    /ORDER BY CASE WHEN pc\.role = 'owner' THEN 0 ELSE 1 END/,
  );
});

test("non-members cannot update tasks in a project", async () => {
  mockProjectAccess(
    {
      [userId]: projectAccess(userId),
    },
    async (query) => {
      if (query.includes("FROM tasks WHERE id = $1")) {
        return { rows: [{ project_id: projectId }] };
      }
      throw new Error("Task data must not be read or changed for a non-member");
    },
  );
  const response = makeResponse();

  await updateTask(
    {
      params: { taskId: "task-1" },
      body: { title: "Changed" },
      user: { id: userId },
    },
    response,
    assert.fail,
  );

  assert.equal(response.statusCode, 403);
});

test("assigned collaborators can update task status", async () => {
  mockProjectAccess(
    {
      [userId]: projectAccess(userId, { collaborator: true }),
    },
    async (query) => {
      if (query.includes("FROM tasks WHERE id = $1")) {
        return { rows: [{ project_id: projectId, assignee: userId }] };
      }
      if (query.includes("FROM tasks_stacks ts")) {
        return { rows: [] };
      }
      throw new Error(`Unexpected query: ${query}`);
    },
  );
  mock.method(pool, "connect", async () => ({
    query: async (query) => {
      if (query.includes("UPDATE tasks")) {
        return { rows: [{ id: "task-1", status: "done" }] };
      }
      return { rows: [] };
    },
    release() {},
  }));
  const response = makeResponse();

  await updateTask(
    {
      params: { taskId: "task-1" },
      body: { status: "done" },
      user: { id: userId },
    },
    response,
    assert.fail,
  );

  assert.equal(response.statusCode, 204);
  assert.equal(response.body, undefined);
});

test("assigned collaborators cannot update owner-only task fields", async () => {
  mockProjectAccess(
    {
      [userId]: projectAccess(userId, { collaborator: true }),
    },
    async (query) => {
      if (query.includes("FROM tasks WHERE id = $1")) {
        return { rows: [{ project_id: projectId, assignee: userId }] };
      }
      throw new Error(`Unexpected query: ${query}`);
    },
  );
  const connect = mock.method(pool, "connect", async () => {
    throw new Error("Assigned collaborators cannot edit task details");
  });
  const response = makeResponse();

  await updateTask(
    {
      params: { taskId: "task-1" },
      body: { title: "Changed title" },
      user: { id: userId },
    },
    response,
    assert.fail,
  );

  assert.equal(response.statusCode, 403);
  assert.deepEqual(response.body, { error: "Forbidden" });
  assert.equal(connect.mock.callCount(), 0);
});

test("project collaborators cannot update tasks assigned to someone else", async () => {
  mockProjectAccess(
    {
      [userId]: projectAccess(userId, { collaborator: true }),
    },
    async (query) => {
      if (query.includes("FROM tasks WHERE id = $1")) {
        return { rows: [{ project_id: projectId, assignee: otherUserId }] };
      }
      throw new Error(`Unexpected query: ${query}`);
    },
  );
  const connect = mock.method(pool, "connect", async () => {
    throw new Error("Unassigned collaborators must not update tasks");
  });
  const response = makeResponse();

  await updateTask(
    {
      params: { taskId: "task-1" },
      body: { title: "Updated task" },
      user: { id: userId },
    },
    response,
    assert.fail,
  );

  assert.equal(response.statusCode, 403);
  assert.deepEqual(response.body, { error: "Forbidden" });
  assert.equal(connect.mock.callCount(), 0);
});

test("outsiders cannot read private projects", async () => {
  mockProjectAccess({
    [userId]: projectAccess(userId),
  });
  const response = makeResponse();

  await getProject(
    { params: { id: projectId }, user: { id: userId } },
    response,
    assert.fail,
  );

  assert.equal(response.statusCode, 403);
});

test("non-owners cannot update or delete projects", async () => {
  mockProjectAccess(
    {
      [userId]: projectAccess(userId, { collaborator: true }),
    },
    async (query) => {
      throw new Error(`Project must not be changed: ${query}`);
    },
  );
  const updateResponse = makeResponse();
  await updateProject(
    {
      params: { id: projectId },
      body: { name: "Changed" },
      user: { id: userId },
    },
    updateResponse,
    assert.fail,
  );

  assert.equal(updateResponse.statusCode, 403);

  const deleteResponse = makeResponse();
  await deleteProject(
    { params: { id: projectId }, user: { id: userId } },
    deleteResponse,
    assert.fail,
  );

  assert.equal(deleteResponse.statusCode, 403);
});
