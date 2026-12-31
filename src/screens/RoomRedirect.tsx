import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { useRoom } from '../hooks/useRoom'
import { Button, Card, Spinner } from '../components/ui'
import { Screen } from '../components/Layout'
import { Vinyl } from '../components/Vinyl'

export function AccessError({ message }: { message: string }) {
  const navigate = useNavigate()
  return (
    <Screen className="flex min-h-[80dvh] flex-col items-center justify-center text-center">
      <Vinyl size={110} />
      <Card className="mt-6 w-full max-w-sm">
        <h1 className="text-xl">Комната недоступна</h1>
        <p className="mt-2 text-[13px] leading-relaxed text-muted">{message}</p>
        <Button className="mt-4 w-full" onClick={() => navigate('/', { replace: true })}>
          На главную
        </Button>
      </Card>
    </Screen>
  )
}

export function RoomRedirect() {
  const { roomId } = useParams<{ roomId: string }>()
  const { view, loading, error } = useRoom(roomId)

  if (error) return <AccessError message={error} />
  if (loading && !view) {
    return (
      <Screen className="flex min-h-[70dvh] items-center justify-center">
        <Spinner className="h-6 w-6 text-amber" />
      </Screen>
    )
  }
  if (!view) return <AccessError message="Не удалось загрузить комнату." />

  if (view.session?.evening.status === 'live') {
    return <Navigate to={`/room/${roomId}/live`} replace />
  }
  return <Navigate to={`/room/${roomId}/lobby`} replace />
}
