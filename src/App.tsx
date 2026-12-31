import { useEffect, useRef } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { AppProvider, useApp } from './state/AppContext'
import { parseStartParam } from './lib/startParam'
import { telegramStartParam } from './lib/telegram'
import { HomeScreen } from './screens/HomeScreen'
import { JoinScreen } from './screens/JoinScreen'
import { RoomRedirect } from './screens/RoomRedirect'
import { LobbyScreen } from './screens/LobbyScreen'
import { LiveScreen } from './screens/LiveScreen'
import { ArchiveScreen } from './screens/ArchiveScreen'
import { EveningDetailScreen } from './screens/EveningDetailScreen'
import { RulesScreen } from './screens/RulesScreen'

function StartParamRedirect() {
  const { backend } = useApp()
  const navigate = useNavigate()
  const handled = useRef(false)

  useEffect(() => {
    if (handled.current) return
    handled.current = true
    const search = new URLSearchParams(window.location.search)
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    const fromTelegram = parseStartParam(telegramStartParam())
    const fromUrl =
      parseStartParam(search.get('startapp')) ??
      parseStartParam(hash.get('tgWebAppStartParam'))
    const secret = fromTelegram ?? fromUrl
    if (!secret) return
    backend
      .joinRoom(secret)
      .then((room) => navigate(`/room/${room.id}`, { replace: true }))
      .catch(() => {
        navigate(`/join/${secret}`, { replace: true })
      })
  }, [backend, navigate])

  return null
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <StartParamRedirect />
        <Routes>
          <Route path="/" element={<HomeScreen />} />
          <Route path="/join/:secret" element={<JoinScreen />} />
          <Route path="/room/:roomId" element={<RoomRedirect />} />
          <Route path="/room/:roomId/lobby" element={<LobbyScreen />} />
          <Route path="/room/:roomId/live" element={<LiveScreen />} />
          <Route path="/room/:roomId/archive" element={<ArchiveScreen />} />
          <Route path="/room/:roomId/archive/:eveningId" element={<EveningDetailScreen />} />
          <Route path="/rules" element={<RulesScreen />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AppProvider>
  )
}
