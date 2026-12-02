import { Router } from 'express'
import { getStacks } from '../handlers/stacks/list.ts'
import { addStackToProject } from '../handlers/projects/stack.ts'

const stacksRouter = Router()

stacksRouter.get('/', getStacks)

stacksRouter.post('/:id', addStackToProject) // Assuming you have a function to handle adding a stack to a project

export default stacksRouter
