import { Router } from 'express'
import { getProfile } from '../handlers/users/get-profile.ts'

const usersRouter = Router()

usersRouter.get('/profile/:id', getProfile)

export default usersRouter
