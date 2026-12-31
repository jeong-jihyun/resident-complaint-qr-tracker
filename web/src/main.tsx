import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import './styles.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Navigate, RouterProvider, createBrowserRouter } from 'react-router-dom'
import { ResidentLayout } from './components/ResidentLayout'
import { OfficeSkeleton } from './components/Skeleton'
import { DEMO_PATH } from './lib/paths'
import { Home } from './pages/Home'
import { NewReport } from './pages/NewReport'
import { EditReport } from './pages/EditReport'
import { MartList, MartSend, NewsDetail, NewsList } from './pages/News'
import { Fee } from './pages/Fee'
import { FeeAdmin } from './pages/OfficeFee'
import { Track } from './pages/Track'
import { Broken, Done, Guide, MyReports, NotFound } from './pages/Resident'

const office = (name: keyof typeof import('./pages/officeBundle')) => async () => ({ Component: (await import('./pages/officeBundle'))[name] })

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
      { path: '/news', element: <NewsList /> },
      { path: '/news/:id', element: <NewsDetail /> },
      { path: '/mart', element: <MartList /> },
      { path: '/mart/send', element: <MartSend /> },
      { path: '/mart/:id', element: <NewsDetail /> },
      { path: '/fee', element: <Fee /> },
      { path: '/my', element: <MyReports /> },
      { path: '/guide', element: <Guide /> },
    ],
  },
  { path: '/office/login', lazy: office('OfficeLogin'), errorElement: <Broken /> },
  { path: '/office/auth', lazy: office('OfficeAuth'), errorElement: <Broken /> },
  { path: '/office/join/:code', lazy: office('OfficeJoin'), errorElement: <Broken /> },
  {
    path: '/office',
    lazy: office('OfficeLayout'),
    HydrateFallback: OfficeSkeleton,
    errorElement: <Broken />,
    children: [
      { index: true, lazy: office('Dashboard') },
      { path: 'reports', lazy: office('Reports') },
      { path: 'reports/:id', lazy: office('Reports') },
      { path: 'news', lazy: office('NewsAdmin') },
      { path: 'fees', element: <FeeAdmin /> },
      { path: 'locations', lazy: office('Locations') },
      { path: 'staff', lazy: office('Staff') },
      { path: 'settings', lazy: office('Settings') },
    ],
  },
  { path: '*', element: <NotFound /> },
])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
