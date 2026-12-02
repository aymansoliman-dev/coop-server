import { Router } from 'express'
import { deleteTask } from '../handlers/tasks/delete.ts'

const tasksRouter = Router()

tasksRouter.delete('/:taskId', deleteTask)

export default tasksRouter