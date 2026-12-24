import './App.css'
import { Basket, Checkout, Orders, Payment, Favorites, Profile, Products, Product, Promo, Login, Registration, ForgotPassword, ResetPassword, Admin, NotFound, ErrorPage } from './pages'
import { Routes, Route } from "react-router"
import { Header, Loader, Toasts, Footer } from './components'
import { useDispatch } from 'react-redux'
import { useEffect, useState } from 'react'
import { actionUser, actionFavorites } from './actions'
import { getMe, getFavorites } from './api'

function App() {

  const dispatch = useDispatch()
  const [isAuthChecked, setIsAuthChecked] = useState(false)

  useEffect(() => {
    // Источник правды о сессии — cookie на сервере, а не данные в localStorage
    getMe()
      .then(({ data, error }) => {
        if (error || !data) {
          localStorage.removeItem("user")
          dispatch(actionUser(null))
        } else {
          localStorage.setItem("user", JSON.stringify(data))
          dispatch(actionUser(data))
          // Подтягиваем избранное пользователя для сердечек и счётчика в шапке
          getFavorites()
            .then((favoritesResult) => {
              if (!favoritesResult.error && favoritesResult.data) {
                dispatch(actionFavorites(favoritesResult.data.ids))
              }
            })
            .catch(() => {})
        }
      })
      .catch(() => {
        localStorage.removeItem("user")
        dispatch(actionUser(null))
      })
      .finally(() => setIsAuthChecked(true))
  }, [dispatch])

  if (!isAuthChecked) {
    return <Loader />
  }

  return (
    <>
    <div className='app'>
      <Header />
      <Routes>
        <Route path='/' element={<Products />} />
        <Route path='/product/:id' element={<Product />} />
        <Route path='/basket' element={<Basket />} />
        <Route path='/checkout' element={<Checkout />} />
        <Route path='/orders' element={<Orders />} />
        <Route path='/pay/:paymentId' element={<Payment />} />
        <Route path='/favorites' element={<Favorites />} />
        <Route path='/promo' element={<Promo />} />
        <Route path='/profile' element={<Profile />} />
        <Route path='/login' element={<Login />} />
        <Route path='/registration' element={<Registration />} />
        <Route path='/forgot-password' element={<ForgotPassword />} />
        <Route path='/reset-password' element={<ResetPassword />} />
        <Route path='/admin' element={<Admin />} />
        <Route path='/errors' element={<ErrorPage />} />
        <Route path='*' element={<NotFound />} />
      </Routes>
      <Footer />
      <Toasts />
    </div>
    </>
  )
}

export default App
