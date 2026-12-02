import { Router } from 'express'
import { verifyUsername } from '../handlers/usernames/verify-username.ts'

const usernamesRouter = Router()

usernamesRouter.get('/verify', verifyUsername)

export default usernamesRouter
