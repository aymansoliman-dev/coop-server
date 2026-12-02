import { Router } from 'express'
import { getNotifications } from '../handlers/notifications/get-notifications.ts'

const notificationsRouter = Router()

notificationsRouter.get('/', getNotifications)

export default notificationsRouter