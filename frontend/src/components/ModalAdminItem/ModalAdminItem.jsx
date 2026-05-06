import styled from "styled-components"
import { Button } from "../Button/Button"

const ModalAdminItemContainer = ({ className, setShowModal }) => {
    const handleClickCancel = () => {
        setShowModal(false)
    }
    return (
        <div className={className}>
            <div className="modal">
                <h2>Добавить продукт</h2>


        

                <div className="block-btn">
                    <Button onClick={handleClickCancel}>Отмена</Button>
                    <Button>Сохранить</Button>
                </div>
            </div>
        </div>
    )
}

export const ModalAdminItem = styled(ModalAdminItemContainer)`
    position: absolute;
    width: 100%;
    height: 100vh;
    background-color: #02020269;    
    z-index: 20;    
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    display: flex;
    justify-content: center;
    align-items: center;

    .modal {
        width: 300px;
        height: 300px;
        background-color: #fff;

        padding: 20px;
        border: 1px solid blue;
        border-radius: 20px;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        align-items: center;
    }
    .block-btn {
        width: 100%;
        display: flex;
        justify-content: space-between;
    }
`