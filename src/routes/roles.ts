import { Router } from 'express'
import { getRoles } from '../handlers/roles/list.ts'

const rolesRouter = Router()

rolesRouter.get('/', getRoles)

export default rolesRouter