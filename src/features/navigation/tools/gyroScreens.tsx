import { useAstro } from '../astro'
import { ToolSkeleton } from '../components/ToolLayout'
import { GyroTool, type GyroMode } from './GyroTool'

function GyroScreen({ mode, testId }: { mode: GyroMode; testId: string }) {
  const astro = useAstro()
  if (!astro) return <ToolSkeleton testId={testId} />
  return <GyroTool astro={astro} mode={mode} />
}

/** Gyro error by the Sun's time azimuth. */
export function SunAzimuthScreen() {
  return <GyroScreen mode="sunAzimuth" testId="nav-sun-azimuth" />
}

/** Gyro error by amplitude (Sun rising or setting). */
export function AmplitudeScreen() {
  return <GyroScreen mode="amplitude" testId="nav-amplitude" />
}

/** Gyro error by the time azimuth of a star or planet. */
export function BodyAzimuthScreen() {
  return <GyroScreen mode="bodyAzimuth" testId="nav-body-azimuth" />
}
