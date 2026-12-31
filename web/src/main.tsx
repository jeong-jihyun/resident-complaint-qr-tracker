import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import './styles.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Navigate, RouterProvider, createBrowserRouter } from 'react-router-dom'
import { OfficeLayout } from './components/OfficeLayout'
import { ResidentLayout } from './components/ResidentLayout'
import { DEMO_PATH } from './lib/paths'
import { Home } from './pages/Home'
import { NewReport } from './pages/NewReport'
import { Dashboard, Locations, Reports, Settings, Staff } from './pages/Office'
import { EditReport } from './pages/EditReport'
import { Track } from './pages/Track'
import { Broken, Done, Guide, MyReports, NotFound } from './pages/Resident'

const router = createBrowserRouter([
  { path: '/', element: <Navigate to={DEMO_PATH} replace /> },
  {
    element: <ResidentLayout />,
    errorElement: <Broken />,
    children: [
      { path: '/r/:token', element: <Home /> },
      { path: '/r/:token/new', element: <NewReport /> },
      { path: '/r/:token/done', element: <Done /> },
      { path: '/s/:lookup', element: <Track /> },
      { path: '/s/:lookup/edit', element: <EditReport /> },
      { path: '/my', element: <MyReports /> },
      { path: '/guide', element: <Guide /> },
    ],
  },
  {
    path: '/office',
    element: <OfficeLayout />,
    errorElement: <Broken />,
    children: [
      { index: true, element: <Dashboard /> },
      { path: 'reports', element: <Reports /> },
      { path: 'locations', element: <Locations /> },
      { path: 'staff', element: <Staff /> },
      { path: 'settings', element: <Settings /> },
    ],
  },
  { path: '*', element: <NotFound /> },
])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
