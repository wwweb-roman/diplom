export const postProduct = (product) => (
    fetch("http://localhost:3000/product", {
        method: "POST",
        credentials: 'include',
        headers: {
            "Content-Type": "application/json;charset=utf-8"
        },
        body: JSON.stringify(product)
    }).then(loaded => loaded.json()).then(loaded => console.log(loaded))
    
)



// {
//             title: "Брюки классические",
//             price: 763,
//             image_url: "https://ir.ozone.ru/s3/multimedia-1-s/wc1000/7267442680.jpg",
//             count: 22,
//             categoryId: 3,
//             discount: 20
//         }