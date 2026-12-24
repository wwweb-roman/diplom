import styled from "styled-components"
import { useForm } from "react-hook-form"
import { yupResolver } from "@hookform/resolvers/yup"
import * as yup from "yup"
import { AuthRegister } from "../../components"


const LOGIN_REGEX = /^\w{3,20}$/
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const AuthSchema = yup.object().shape({
    login: yup
        .string()
        .trim()
        .required("Заполните логин или e-mail")
        .test(
            "login-or-email",
            "Неверный логин или e-mail",
            (value) => {
                if (!value) return true
                if (value.includes("@")) return value.length <= 100 && EMAIL_REGEX.test(value)
                return LOGIN_REGEX.test(value)
            }
        ),
    password: yup
        .string()
        .required("Заполните пароль")
        .min(6, "Пароль должен быть от 6 до 60 символов")
        .max(60, "Пароль должен быть от 6 до 60 символов")
})

const htmlInfo = { formTitle: "Авторизация", pageToOtherForm: "registration", btnTitle: "Войти",  linkTitle: "Зарегистрироваться", forgotPassword: true }

const LoginContainer = ({ className }) => {

    const formHook = useForm({
        defaultValues: {
            login: "",
            password: ""
        },
        resolver: yupResolver(AuthSchema)
    })

    return (
        <div className={className}>
            <AuthRegister htmlInfo={htmlInfo} formHook={formHook} />
        </div>
    )
}

export const Login = styled(LoginContainer)`
        
`