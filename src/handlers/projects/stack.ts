import type { Request, Response, NextFunction } from 'express'
import pool from '../../db/pool.ts'
import { getAuthenticatedUserId } from '../authentication.ts'
import { getProjectAccess } from './authorization.ts'

export async function getProjectStack(request: Request, response: Response, next: NextFunction) {
    try {
        const authenticatedUserId = getAuthenticatedUserId(request)
        if (!authenticatedUserId) return response.status(403).json({ message: 'Forbidden' })

        const projectIdParam = request.params.id
        if (Array.isArray(projectIdParam)) {
            return response.status(400).json({ message: 'Invalid project ID' })
        }

        const projectId = projectIdParam
        const access = await getProjectAccess(projectId, authenticatedUserId)
        if (!access) return response.status(404).json({ message: 'Project not found' })
        if (!access.project.public && !access.isOwner && !access.isCollaborator) {
            return response.status(403).json({ message: 'Forbidden' })
        }

        const result = await pool.query(`
            SELECT s.id, s.name
            FROM stacks s
            JOIN projects_stacks ps ON ps.stack_id = s.id
            WHERE ps.project_id = $1
        `, [projectId])
        return response.status(200).json(result.rows)
    }
    catch (error) { next(error) }
}

export async function addStackToProject(request: Request, response: Response, next: NextFunction) {
    try {
        const authenticatedUserId = getAuthenticatedUserId(request)
        if (!authenticatedUserId) return response.status(403).json({ message: 'Forbidden' })

        const projectIdParam = request.params.id
        if (Array.isArray(projectIdParam)) {
            return response.status(400).json({ message: 'Invalid project ID' })
        }

        const projectId = projectIdParam
        const access = await getProjectAccess(projectId, authenticatedUserId)
        if (!access) return response.status(404).json({ message: 'Project not found' })

        if (!access.isOwner) {
            return response.status(403).json({ message: 'Forbidden' })
        }

        const stack = request.body

        if (!stack || !Array.isArray(stack)) {
            return response.status(400).json({ message: 'Invalid stack data' })
        }

        const stackNames = new Set<string>()
        for (const s of stack) {
            if (
                !s ||
                typeof s !== 'object' ||
                typeof s.name !== 'string' ||
                !s.name
            ) {
                return response.status(400).json({ message: 'Invalid stack data' })
            }
            stackNames.add(s.name)
        }

        const client = await pool.connect()
        try {
            await client.query('BEGIN')

            const stackIds: string[] = []
            for (const name of stackNames) {
                const result = await client.query(`
                    INSERT INTO stacks (name)
                    VALUES ($1)
                    ON CONFLICT (name)
                    DO UPDATE SET name = EXCLUDED.name
                    RETURNING id;
                `, [name])

                stackIds.push(result.rows[0].id)
            }

            for (const stackId of stackIds) {
                await client.query(`
                INSERT INTO projects_stacks (project_id, stack_id)
                VALUES ($1, $2)
                ON CONFLICT (project_id, stack_id) DO NOTHING;
            `, [projectId, stackId])
            }

            if (stackIds.length === 0) {
                await client.query(`
                    DELETE FROM projects_stacks
                    WHERE project_id = $1
                `, [projectId])
            }
            else {
                await client.query(`
                    DELETE FROM projects_stacks
                    WHERE project_id = $1
                    AND NOT (stack_id = ANY($2::uuid[]))
                `, [projectId, stackIds])
            }

            await client.query('COMMIT')
        }
        catch (error) {
            await client.query('ROLLBACK')
            throw error
        }
        finally {
            client.release()
        }

        return response.status(200).json({ message: 'Project stacks updated successfully' })
    }
    catch (error) { next(error) }
}