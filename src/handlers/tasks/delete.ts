import type { Request, Response, NextFunction } from 'express'
import pool from '../../db/pool.ts'
import { getAuthenticatedUserId } from '../authentication.ts'
import { getProjectAccess } from '../projects/authorization.ts'

export async function deleteTask(request: Request, response: Response, next: NextFunction) {
    try {
        const authenticatedUserId = getAuthenticatedUserId(request)
        if (!authenticatedUserId) return response.status(403).json({ message: 'Forbidden' })
          
      const taskId = request.params.taskId
      if (!taskId) return response.status(400).json({ message: 'Bad request! Missing task ID' })

      const task = await pool.query(
        'SELECT project_id FROM tasks WHERE id = $1',
        [taskId]
      )

      if (task.rows.length === 0) {
        return response.status(404).json({ message: 'Task not found or you do not have permission to delete it' })
      }

      const projectId = task.rows[0].project_id
      const access = await getProjectAccess(projectId, authenticatedUserId)
      if (!access) return response.status(404).json({ message: 'Project not found' })
      if (!access.isOwner && !access.isCollaborator) {
        return response.status(403).json({ message: 'Forbidden' })
      }

      const result = await pool.query(
        'DELETE FROM tasks WHERE id = $1 AND project_id = $2 RETURNING *',
        [taskId, projectId]
      )
      
      if (result.rowCount === 0) {
        return response.status(404).json({ message: 'Task not found or you do not have permission to delete it' })
      }

      return response.status(200).json({ message: 'Task deleted successfully' })
    }
    catch (error) { next(error) }
}