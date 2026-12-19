import assert from 'node:assert/strict'
import { afterEach, mock, test } from 'node:test'

process.env.DATABASE_URL ||= 'postgresql://test:test@127.0.0.1:5432/test'

const { default: pool } = await import('../src/db/pool.ts')
const { getProject } = await import('../src/handlers/projects/detail.ts')
const { updateProject } = await import('../src/handlers/projects/update.ts')
const { deleteProject } = await import('../src/handlers/projects/delete.ts')
const { getProjectCollaborators } = await import('../src/handlers/projects/collaborators.ts')
const { getProjectTasks } = await import('../src/handlers/projects/tasks.ts')
const { getProjectAssets } = await import('../src/handlers/projects/assets.ts')
const { getProjectStack, addStackToProject } = await import('../src/handlers/projects/stack.ts')
const { postTask } = await import('../src/handlers/projects/post-task.ts')
const { deleteTask } = await import('../src/handlers/tasks/delete.ts')
const { updateTask } = await import('../src/handlers/tasks/update.ts')

const projectId = 'project-1'
const userId = 'user-1'
const otherUserId = 'user-2'

function makeResponse() {
  return {
    statusCode: undefined,
    body: undefined,
    status(code) {
      this.statusCode = code
      return this
    },
    json(body) {
      this.body = body
      return this
    },
  }
}

function projectAccess(user, { owner = false, collaborator = false, private: isPrivate = true } = {}) {
  return {
    rows: [{
      private: isPrivate,
      public: !isPrivate,
      is_owner: owner,
      is_collaborator: collaborator,
    }],
  }
}

function mockProjectAccess(accessByUser, extraQuery = async () => ({ rows: [] })) {
  mock.method(pool, 'query', async (query, values = []) => {
    if (query.includes('FROM projects p')) {
      return accessByUser[values[1]] ?? { rows: [] }
    }
    return extraQuery(query, values)
  })
}

afterEach(() => mock.restoreAll())

test('task creation rejects users who are not project owners or members', async () => {
  mockProjectAccess({
    [userId]: projectAccess(userId),
  })
  const connect = mock.method(pool, 'connect', async () => {
    throw new Error('Should not connect for an unauthorized user')
  })
  const response = makeResponse()

  await postTask(
    { params: { id: projectId }, body: { title: 'Task', priority: 'medium' }, user: { id: userId } },
    response,
    assert.fail,
  )

  assert.equal(response.statusCode, 403)
  assert.deepEqual(response.body, { message: 'Forbidden' })
  assert.equal(connect.mock.callCount(), 0)
})

test('task creation rejects an assignee outside the project', async () => {
  mockProjectAccess({
    [userId]: projectAccess(userId, { owner: true }),
    [otherUserId]: projectAccess(otherUserId),
  })
  const connect = mock.method(pool, 'connect', async () => {
    throw new Error('Should not connect for an invalid assignee')
  })
  const response = makeResponse()

  await postTask(
    {
      params: { id: projectId },
      body: { title: 'Task', priority: 'medium', assignee: otherUserId },
      user: { id: userId },
    },
    response,
    assert.fail,
  )

  assert.equal(response.statusCode, 400)
  assert.deepEqual(response.body, { message: 'Assignee must be a project member' })
  assert.equal(connect.mock.callCount(), 0)
})

test('project members can create tasks assigned to another project member', async () => {
  mockProjectAccess({
    [userId]: projectAccess(userId, { collaborator: true }),
    [otherUserId]: projectAccess(otherUserId, { collaborator: true }),
  })
  const queries = []
  mock.method(pool, 'connect', async () => ({
    query: async (query) => {
      queries.push(query)
      if (query.includes('INSERT INTO tasks')) {
        return { rows: [{ id: 'task-1', title: 'Task' }] }
      }
      return { rows: [] }
    },
    release() {},
  }))
  const response = makeResponse()

  await postTask(
    {
      params: { id: projectId },
      body: { title: 'Task', priority: 'medium', assignee: otherUserId },
      user: { id: userId },
    },
    response,
    assert.fail,
  )

  assert.equal(response.statusCode, 201)
  assert.equal(queries.some((query) => query.includes('INSERT INTO tasks')), true)
})

test('task deletion rejects users without access to its project', async () => {
  mockProjectAccess({
    [userId]: projectAccess(userId),
  }, async (query) => {
    if (query.includes('SELECT project_id FROM tasks')) {
      return { rows: [{ project_id: projectId }] }
    }
    throw new Error(`Unexpected query: ${query}`)
  })
  const response = makeResponse()

  await deleteTask(
    { params: { taskId: 'task-1' }, user: { id: userId } },
    response,
    assert.fail,
  )

  assert.equal(response.statusCode, 403)
  assert.deepEqual(response.body, { message: 'Forbidden' })
})

test('project owners can delete tasks in their project', async () => {
  mockProjectAccess({
    [userId]: projectAccess(userId, { owner: true }),
  }, async (query) => {
    if (query.includes('SELECT project_id FROM tasks')) {
      return { rows: [{ project_id: projectId }] }
    }
    if (query.includes('DELETE FROM tasks')) {
      return { rowCount: 1, rows: [{ id: 'task-1' }] }
    }
    throw new Error(`Unexpected query: ${query}`)
  })
  const response = makeResponse()

  await deleteTask(
    { params: { taskId: 'task-1' }, user: { id: userId } },
    response,
    assert.fail,
  )

  assert.equal(response.statusCode, 200)
  assert.deepEqual(response.body, { message: 'Task deleted successfully' })
})

test('non-members cannot list tasks in a public project', async () => {
  mockProjectAccess({
    [userId]: projectAccess(userId, { private: false }),
  }, async () => {
    throw new Error('Task rows must not be read for a non-member')
  })
  const response = makeResponse()

  await getProjectTasks(
    { params: { id: projectId }, user: { id: userId } },
    response,
    assert.fail,
  )

  assert.equal(response.statusCode, 403)
})

test('non-members cannot read project assets', async () => {
  mockProjectAccess({
    [userId]: projectAccess(userId),
  }, async () => {
    throw new Error('Assets must not be read for a non-member')
  })
  const response = makeResponse()

  await getProjectAssets(
    { params: { id: projectId }, user: { id: userId } },
    response,
    assert.fail,
  )

  assert.equal(response.statusCode, 403)
})

test('non-members cannot read or change stacks in a project', async () => {
  mockProjectAccess({
    [userId]: projectAccess(userId, { private: false }),
  }, async () => {
    throw new Error('Project stacks must not be accessed for a non-member')
  })
  const connect = mock.method(pool, 'connect', async () => {
    throw new Error('Project stacks must not be changed for a non-member')
  })
  const readResponse = makeResponse()
  await getProjectStack(
    { params: { id: projectId }, user: { id: userId } },
    readResponse,
    assert.fail,
  )

  assert.equal(readResponse.statusCode, 403)

  const writeResponse = makeResponse()
  await addStackToProject(
    { params: { id: projectId }, body: [], user: { id: userId } },
    writeResponse,
    assert.fail,
  )

  assert.equal(writeResponse.statusCode, 403)
  assert.equal(connect.mock.callCount(), 0)
})

test('non-members cannot list project collaborators', async () => {
  mockProjectAccess({
    [userId]: projectAccess(userId, { private: false }),
  }, async () => {
    throw new Error('Collaborators must not be read for a non-member')
  })
  const response = makeResponse()

  await getProjectCollaborators(
    { params: { id: projectId }, user: { id: userId } },
    response,
    assert.fail,
  )

  assert.equal(response.statusCode, 403)
})

test('non-members cannot update tasks in a project', async () => {
  mockProjectAccess({
    [userId]: projectAccess(userId),
  }, async (query) => {
    if (query.includes('SELECT project_id FROM tasks')) {
      return { rows: [{ project_id: projectId }] }
    }
    throw new Error('Task data must not be read or changed for a non-member')
  })
  const response = makeResponse()

  await updateTask(
    { params: { taskId: 'task-1' }, body: { title: 'Changed' }, user: { id: userId } },
    response,
    assert.fail,
  )

  assert.equal(response.statusCode, 403)
})

test('outsiders cannot read private projects', async () => {
  mockProjectAccess({
    [userId]: projectAccess(userId),
  })
  const response = makeResponse()

  await getProject(
    { params: { id: projectId }, user: { id: userId } },
    response,
    assert.fail,
  )

  assert.equal(response.statusCode, 403)
})

test('non-owners cannot update or delete projects', async () => {
  mockProjectAccess({
    [userId]: projectAccess(userId, { collaborator: true }),
  }, async (query) => {
    throw new Error(`Project must not be changed: ${query}`)
  })
  const updateResponse = makeResponse()
  await updateProject(
    { params: { id: projectId }, body: { name: 'Changed' }, user: { id: userId } },
    updateResponse,
    assert.fail,
  )

  assert.equal(updateResponse.statusCode, 403)

  const deleteResponse = makeResponse()
  await deleteProject(
    { params: { id: projectId }, user: { id: userId } },
    deleteResponse,
    assert.fail,
  )

  assert.equal(deleteResponse.statusCode, 403)
})
