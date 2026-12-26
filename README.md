<div align="center">
  <h1>
    <img src="https://raw.githubusercontent.com/aymansoliman-dev/coop/main/public/coop.svg" alt="Coop logo" width="32" align="center" />
    coop-server.
  </h1>

  <p><strong>The API that powers Coop.</strong></p>

  <p>
    <a href="https://cooop.vercel.app">Live application</a>
    ·
    <a href="https://github.com/aymansoliman-dev/coop">Frontend repository</a>
    ·
    <a href="https://github.com/aymansoliman-dev/coop-server">Backend repository</a>
  </p>
</div>

---

## Overview

`coop-server` is the backend service for [Coop](https://cooop.vercel.app), a collaborative project management application. It provides the API and server-side functionality used by the Coop frontend, including authentication, user profiles, projects, tasks, collaboration, notifications, and image handling.

The service is built with **Express 5**, **TypeScript**, and **PostgreSQL**. It uses cookie-based authentication and supports real-time communication through Socket.IO.

## Features

- **Authentication** — account registration, login, logout, and authenticated user access.
- **User profiles** — profile data, usernames, and social links.
- **Projects and collaboration** — project creation, project details, collaborators, and access control.
- **Task management** — create, retrieve, update, and manage project tasks.
- **Notifications** — notification-related API functionality and real-time communication support.
- **Media processing** — image uploads and processing with Sharp, plus color extraction with Node Vibrant.
- **Cloud storage** — image storage through Vercel Blob.
- **Input sanitization** — HTML sanitization with DOMPurify and JSDOM.

## Tech stack

| Category                | Technology                                 |
| ----------------------- | ------------------------------------------ |
| Runtime                 | Node.js                                    |
| Language                | TypeScript                                 |
| API framework           | Express 5                                  |
| Database                | PostgreSQL                                 |
| Database client         | node-postgres (`pg`)                       |
| Authentication          | JSON Web Tokens, bcrypt, HTTP-only cookies |
| Real-time communication | Socket.IO                                  |
| File uploads            | Multer                                     |
| Image processing        | Sharp, Node Vibrant                        |
| Object storage          | Vercel Blob                                |
| Sanitization            | DOMPurify, JSDOM                           |
| Package manager         | pnpm                                       |
| Linting                 | Oxlint                                     |

## Getting started

### Prerequisites

- Node.js (use the version specified in [`.node-version`](./.node-version))
- pnpm `12.4.2`
- A PostgreSQL database
- A Vercel Blob read/write token if you want to use image uploads

### 1. Clone the repository

```bash
git clone https://github.com/aymansoliman-dev/coop-server.git
cd coop-server
```

### 2. Install dependencies

```bash
pnpm install
```

### 3. Configure environment variables

Create a `.env` file in the project root:

```env
PORT=8080
DATABASE_URL=postgresql://USER:PASSWORD@HOST/DBNAME
JWT_SECRET=replace-this-with-a-long-random-secret
BLOB_READ_WRITE_TOKEN=your-vercel-blob-token
CLIENT_URL=http://localhost:3000
NODE_ENV=development
```

See [`.env.example`](./.env.example) for the environment variable template. Never commit real credentials or secrets.

| Variable                | Description                                                                     |
| ----------------------- | ------------------------------------------------------------------------------- |
| `PORT`                  | Port the API server listens on.                                                 |
| `DATABASE_URL`          | PostgreSQL connection string.                                                   |
| `JWT_SECRET`            | Secret used to sign and verify authentication tokens. Use a long, random value. |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob token used for media storage.                                       |
| `CLIENT_URL`            | Frontend origin allowed by the API's CORS configuration.                        |
| `NODE_ENV`              | Runtime environment, such as `development` or `production`.                     |

### 4. Set up the database

Apply the SQL schema to an empty PostgreSQL database:

```bash
psql "$DATABASE_URL" -f db/schema.sql
```

Make sure `DATABASE_URL` points to the database you intend to initialize.

### 5. Start the server

```bash
pnpm start
```

The server uses the configured `PORT`. For local development, the example configuration uses port `8080`.

## Available scripts

| Command         | Description                              |
| --------------- | ---------------------------------------- |
| `pnpm start`    | Starts the API server.                   |
| `pnpm lint`     | Runs Oxlint.                             |
| `pnpm lint:fix` | Runs Oxlint and applies supported fixes. |

## Frontend connection

The Coop frontend communicates with this service through its API base URL. Configure the frontend's `NEXT_PUBLIC_API_URL` to point to the backend:

```env
NEXT_PUBLIC_API_URL=http://localhost:8080
```

For local development, make sure `CLIENT_URL` in the backend environment matches the exact origin used by the frontend. When deploying, set it to the production frontend origin (without an extra trailing slash), and set the frontend API URL to the deployed backend URL.

The API uses credentialed CORS and HTTP-only authentication cookies, so frontend requests that rely on the login session must send credentials.

## Deployment

The backend is designed to run as a Node.js service. When deploying:

1. Connect this repository to your hosting provider.
2. Set the required environment variables in the provider's dashboard.
3. Provision a PostgreSQL database and set `DATABASE_URL`.
4. Apply `db/schema.sql` if the production database has not already been initialized, or run the migration above on an existing database.
5. Set `CLIENT_URL` to the deployed Coop frontend origin.
6. Set `BLOB_READ_WRITE_TOKEN` if production image uploads are enabled.
7. Ensure the hosting provider exposes the configured `PORT`.

Do not put secrets in source control or expose them through frontend environment variables.

## Related project

- **Coop frontend:** [aymansoliman-dev/coop](https://github.com/aymansoliman-dev/coop)
- **Live application:** [cooop.vercel.app](https://cooop.vercel.app)

## Contributing

Issues and pull requests are welcome. For substantial changes, open an issue first to discuss the proposed change.

Before submitting a pull request, run:

```bash
pnpm lint
```

## License

No license has been specified for this repository yet. Unless a license is added, the project remains under the default copyright terms; please check with the maintainers before redistributing or reusing the code.
