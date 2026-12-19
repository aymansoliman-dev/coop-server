import type { Request, Response, NextFunction } from 'express'
import pool from '../../db/pool.ts'
import { getAuthenticatedUserId } from '../authentication.ts'
import { getProjectAccess } from './authorization.ts'

const allowedFields = {
    name: 'name',
    statement: 'statement',
    logo: 'logo',
    theme: 'theme',
    private: 'private',
} as const

type AllowedField = keyof typeof allowedFields

export async function updateProject(
    request: Request,
    response: Response,
    next: NextFunction,
) {
    try {
        const authenticatedUserId = getAuthenticatedUserId(request)

        if (!authenticatedUserId) {
            return response.status(403).json({ message: 'Forbidden' })
        }

        const projectId = request.params.id

        if (Array.isArray(projectId)) {
            return response.status(400).json({ message: 'Invalid project ID' })
        }

        if (!projectId) {
            return response
                .status(400)
                .json({ message: 'Bad request! Missing project ID' })
        }

        const access = await getProjectAccess(projectId, authenticatedUserId)
        if (!access) {
            return response.status(404).json({ message: 'Project not found' })
        }
        if (!access.isOwner) {
            return response.status(403).json({ message: 'Forbidden' })
        }

        const requestBody = request.body as Record<string, unknown>
        const entries = Object.entries(requestBody)

        if (entries.length === 0) {
            return response
                .status(400)
                .json({ message: 'At least one field is required' })
        }

        const assignments: string[] = []
        const values: unknown[] = []

        for (const [field, value] of entries) {
            if (!(field in allowedFields)) {
                return response.status(400).json({
                    message: `Field '${field}' cannot be updated`,
                })
            }

            const column = allowedFields[field as AllowedField]

            assignments.push(`"${column}" = $${values.length + 1}`)
            values.push(value)
        }

        values.push(projectId)
        values.push(authenticatedUserId)

        const projectIdParameter = values.length - 1
        const ownerIdParameter = values.length

        const result = await pool.query(
            `
                UPDATE projects
                SET ${assignments.join(', ')}
                WHERE id = $${projectIdParameter}
                  AND owner_id = $${ownerIdParameter}
                RETURNING *
            `,
            values,
        )

        if (result.rowCount === 0) {
            return response.status(404).json({
                message: 'Project not found or you do not have permission to update it',
            })
        }

        return response.status(200).json({
            message: 'Project updated successfully',
            project: result.rows[0],
        })
    } catch (error) {
        next(error)
    }
}