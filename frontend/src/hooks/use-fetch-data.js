import { useCallback, useState } from "react"
import { useDispatch } from "react-redux"
import { useNavigate } from "react-router"
import { actionUser } from "../actions"

export const useFetchData = () => {

    const dispatch = useDispatch()
    const navigate = useNavigate()

    const [isLoading, setIsLoading] = useState(false)

    // Сессия недействительна (протухла/устарела): сбрасываем пользователя и идём на вход
    const handleUnauthorized = useCallback(() => {
        localStorage.removeItem("user")
        dispatch(actionUser(null))
        navigate("/login")
    }, [dispatch, navigate])

    const fetchData = useCallback(async (request, actionError, actionData, requestArguments = []) => {
        setIsLoading(true)

        try {
            const { data, error, status } = await request(...requestArguments)
            if (status === 401) {
                handleUnauthorized()
            } else if (error) {
                dispatch(actionError(error))
                navigate("/errors")
            } else {
                dispatch(actionData(data))
            }
        } catch (err) {
            dispatch(actionError(err.message))
            navigate("/errors")
        } finally {
            setIsLoading(false)
        }
    }, [dispatch, navigate, handleUnauthorized])

    const fetchMultiplyData = useCallback(async (requestsArray, actionError, actionsArray = [], requestArguments = []) => {
        setIsLoading(true)

        try {
            const promises = requestsArray.map((request, index) => {
                const args = requestArguments[index]
                return request(...args)
            })

            const results = await Promise.all(promises)

            for (let index = 0; index < results.length; index++) {
                const { data, error, status } = results[index]
                const action = actionsArray[index]

                if (status === 401) {
                    handleUnauthorized()
                    return
                } else if (error) {
                    dispatch(actionError(error))
                    navigate("/errors")
                    return
                } else if (action) {
                    dispatch(action(data))
                }
            }
        } catch (e) {
            dispatch(actionError(e.message))
            navigate("/errors")
        } finally {
            setIsLoading(false)
        }
    }, [dispatch, navigate, handleUnauthorized])

    return { fetchData, fetchMultiplyData, isLoading }
}
