import type { Request, Response, NextFunction } from 'express'
import { getAuthenticatedUserId } from '../authentication.ts'
import { getProjectAccess } from './authorization.ts'

export async function getProject(request: Request, response: Response, next: NextFunction) {
    try {
        const authenticatedUserId = getAuthenticatedUserId(request)
        if (!authenticatedUserId) return response.status(403).json({ message: 'Forbidden' })

        const projectIdParam = request.params.id
        if (Array.isArray(projectIdParam)) {
            return response.status(400).json({ message: 'Invalid project ID' })
        }

        const access = await getProjectAccess(projectIdParam, authenticatedUserId)
        if (!access) return response.status(404).json({ message: 'Project not found' })

        if (access.project.public || access.isOwner || access.isCollaborator) {
            return response.status(200).json(access.project)
        }

        return response.status(403).json({ message: 'Forbidden' })
    }
    catch (error) { next(error) }
}