import { clearDriveInput } from '../controls/input'
import { createMission } from './missionState'

export { cameraFocus, drivingViews, routePoint, type DrivingView } from './missionState'
export const game = createMission({ clearDriveInput })
