# Tài liệu thiết kế AI tư vấn mua sắm Thông Vân

| Thuộc tính | Nội dung |
|---|---|
| Trạng thái | Bản thiết kế đề xuất — chờ thống nhất trước khi triển khai |
| Phạm vi | Trợ lý hội thoại cho khách hàng trên website Thông Vân |
| Phiên bản | 1.0 |
| Ngày lập | 23/11/2026 |

## 1. Tóm tắt

AI tư vấn mua sắm giúp khách hàng tìm **sản phẩm cụ thể đang được lưu trong database**, kiểm tra thông tin bán hàng hiện tại và chọn sản phẩm phù hợp với nhu cầu. Khách có thể hỏi bằng tên/model/SKU, hỏi một thương hiệu hoặc mô tả nhu cầu tự nhiên như “nhà 4 người, ngân sách 12 triệu, nên mua tủ lạnh nào?”.

Mô hình ngôn ngữ chịu trách nhiệm hiểu câu hỏi, hỏi làm rõ và diễn giải kết quả. Backend chịu trách nhiệm tra cứu database và trả dữ liệu sản phẩm có cấu trúc. AI chỉ được giới thiệu hoặc khẳng định thông tin sản phẩm dựa trên kết quả tra cứu đó; không tự nhớ hoặc tự tạo tên hàng, giá, tồn kho hay thông số.

## 2. Bối cảnh hiện tại

Website đã có danh mục sản phẩm, trang chi tiết và khung chat hỗ trợ khách hàng. Khung chat hiện tại là kênh nhắn tin với nhân viên, lưu hội thoại và hỗ trợ ảnh; chưa phải chatbot AI tư vấn mua hàng.

Entity `product` hiện có các trường phục vụ tra cứu gồm `sku`, `name`, `brand`, `category`, `price`, `oldPrice`, `stock`, `description`, `rating`, `sold`, `warrantyMonths`, `installMinutes`, kích thước/khối lượng đóng gói và trạng thái `active`. Thông tin kỹ thuật chuyên ngành như dung tích tủ lạnh, kích thước màn hình, độ phân giải, công nghệ Inverter và mức tiêu thụ điện chưa có trường cấu trúc riêng trong entity. Một phần có thể đang nằm trong `description`, nhưng văn bản tự do không bảo đảm đầy đủ hoặc nhất quán.

## 3. Mục tiêu và ngoài phạm vi

### 3.1 Mục tiêu

- Tìm được đúng sản phẩm được nhắc đến bằng tên, model hoặc SKU, kể cả khi khách gõ thiếu dấu hoặc sai nhẹ.
- Trả lời các câu hỏi về sản phẩm, giá, tồn kho và thông tin bán hàng bằng dữ liệu hiện hành từ hệ thống.
- Tư vấn lựa chọn bằng cách đối chiếu nhu cầu khách hàng với các sản phẩm thực tế và thông số có căn cứ.
- Hỏi bổ sung khi nhu cầu hoặc dữ liệu chưa đủ để đưa ra khuyến nghị đáng tin.
- Từ chối lịch sự các câu hỏi không thuộc phạm vi Thông Vân.
- Chuyển khách sang nhân viên khi AI không giải quyết được hoặc khách yêu cầu hỗ trợ người thật.

### 3.2 Phạm vi MVP

- Tra cứu tên sản phẩm, SKU/model, hãng, danh mục, giá, khuyến mãi, tồn kho, bảo hành, lắp đặt, mô tả và đánh giá nếu dữ liệu tồn tại.
- Tư vấn và so sánh sản phẩm đang bán dựa trên ngân sách, số người dùng, không gian, mục đích và ưu tiên do khách cung cấp.
- Đưa thẻ sản phẩm có đường dẫn tới trang chi tiết, giá và trạng thái hàng lấy từ API.
- Hỗ trợ khách chưa đăng nhập đặt câu hỏi về sản phẩm công khai.
- Có lối chuyển tiếp tới chat nhân viên hiện tại.

### 3.3 Ngoài phạm vi MVP

- Trả lời kiến thức chung không liên quan đến sản phẩm/dịch vụ của Thông Vân.
- Tự đặt hàng, thanh toán, thay đổi đơn hoặc cam kết thời gian giao nếu không tra cứu qua nghiệp vụ tương ứng.
- Trả lời trạng thái đơn hàng riêng tư khi chưa xác thực khách hàng.
- Suy đoán thông số không có trong database hoặc quảng bá sản phẩm không tồn tại.

## 4. Người dùng và tình huống sử dụng

1. **Tìm mẫu cụ thể:** “Cửa hàng có Samsung RT35K5982S8 không?”
2. **Tìm theo tên gần đúng:** “Tủ lạnh Panasonic 300 lít màu bạc.”
3. **Kiểm tra thương hiệu/danh mục:** “Shop có TV LG nào còn hàng?”
4. **Tư vấn theo nhu cầu:** “Nhà 4 người, bếp nhỏ, khoảng 12 triệu thì chọn tủ lạnh nào?”
5. **So sánh:** “Hai mẫu này khác nhau gì, mẫu nào tiết kiệm điện hơn?”
6. **Hỏi ngoài phạm vi:** “Viết giúp tôi một bài thơ.”
7. **Dữ liệu thiếu:** “Tủ lạnh nào ít tốn điện nhất?” khi danh mục chưa có mức tiêu thụ điện có cấu trúc.

## 5. Nguyên tắc sản phẩm

1. **Database là nguồn sự thật:** tên hàng, SKU, giá, tồn kho, khuyến mãi, thông số và trạng thái bán phải lấy từ API/backend.
2. **Tìm theo sản phẩm cụ thể:** không được dừng ở kết luận “có thương hiệu LG”; phải trả về các dòng sản phẩm phù hợp và trạng thái của từng dòng.
3. **Tách tìm kiếm khỏi suy luận:** backend xác định tập sản phẩm hợp lệ; AI phân tích tập đó theo nhu cầu khách.
4. **Nêu căn cứ:** mỗi đề xuất phải gắn với thuộc tính đã tra được, ví dụ giá, dung tích, kích thước, bảo hành hoặc công dụng.
5. **Không đủ căn cứ thì nói rõ:** hỏi thêm, nêu trường dữ liệu còn thiếu hoặc đề nghị nhân viên hỗ trợ.
6. **Một câu hỏi làm rõ mỗi lượt nếu có thể:** không bắt khách điền biểu mẫu dài trước khi được tư vấn.
7. **Không để AI thực thi truy vấn tùy ý:** AI chỉ gọi các công cụ backend được định nghĩa trước và chỉ đọc dữ liệu công khai trong MVP.

## 6. Luồng hội thoại và xử lý

```mermaid
sequenceDiagram
    actor Customer as Khách hàng
    participant UI as Khung chat tư vấn
    participant API as Backend Thông Vân
    participant DB as MySQL
    participant AI as Mô hình AI

    Customer->>UI: Hỏi về sản phẩm hoặc nhu cầu mua
    UI->>API: Gửi câu hỏi và ngữ cảnh hội thoại cần thiết
    API->>AI: Phân loại ý định, trích xuất tên/model/nhu cầu
    AI-->>API: Yêu cầu gọi công cụ tra cứu có schema
    API->>DB: Tìm sản phẩm bằng truy vấn tham số hóa
    DB-->>API: Sản phẩm phù hợp và trường công khai
    API->>AI: Cung cấp kết quả tra cứu đã giới hạn
    AI-->>API: Câu trả lời, căn cứ, danh sách product ID
    API->>DB: Đọc lại dữ liệu hiển thị mới nhất theo ID
    DB-->>API: Giá, tồn kho, ảnh và thông tin hiện hành
    API-->>UI: Nội dung trả lời và thẻ sản phẩm
    UI-->>Customer: Hiển thị tư vấn và liên kết xem sản phẩm
```

### 6.1 Phân loại ý định

Backend/AI phân loại câu hỏi vào các ý định trong phạm vi:

- `product_lookup`: tìm tên/model/SKU cụ thể.
- `catalog_search`: tìm theo hãng, danh mục, khoảng giá hoặc trạng thái hàng.
- `product_advice`: tư vấn theo nhu cầu.
- `product_compare`: so sánh các sản phẩm cụ thể.
- `store_policy`: hỏi về chính sách/dịch vụ đã được hệ thống cấu hình.
- `order_support`: câu hỏi đơn hàng; chỉ mở rộng sau khi có xác thực và API nghiệp vụ phù hợp.
- `out_of_scope`: chủ đề không liên quan.

Nếu không chắc câu hỏi thuộc phạm vi nào, bot hỏi lại theo hướng gắn với cửa hàng, không tự mở rộng sang kiến thức chung.

### 6.2 Tìm sản phẩm

Thứ tự ưu tiên kết quả đề xuất:

1. SKU hoặc mã model khớp chính xác.
2. Tên sản phẩm khớp chính xác sau chuẩn hóa dấu, chữ hoa/thường và khoảng trắng.
3. Tên chứa cụm từ khách hỏi hoặc khớp token tên/model gần đúng.
4. Kết hợp điều kiện hãng, danh mục, giá, trạng thái `active` và tồn kho.
5. Tìm các từ khóa trong `description` như một tín hiệu bổ sung, không coi mô tả là thông số chuẩn nếu định dạng không kiểm chứng được.

Tìm kiếm gần đúng chỉ dùng để xếp hạng ứng viên. Nếu nhiều mẫu gần nhau hoặc độ khớp thấp, bot phải hỏi khách xác nhận thay vì khẳng định đã tìm đúng mẫu. Phải phân biệt “đang bán”, “còn hàng”, “hết hàng” và “không tìm thấy”.

### 6.3 Tư vấn và xếp hạng

1. Trích xuất ràng buộc cứng: ngân sách tối đa/tối thiểu, loại sản phẩm, mẫu hoặc hãng bắt buộc, kích thước/dung tích tối thiểu, còn hàng.
2. Trích xuất ưu tiên mềm: tiết kiệm điện, ít ồn, dễ lắp đặt, nhiều tính năng, đánh giá cao.
3. Nếu thiếu dữ liệu đầu vào ảnh hưởng lớn đến quyết định, hỏi một câu ngắn. Ví dụ: “Ngân sách tối đa của bạn khoảng bao nhiêu?”
4. Backend lọc sản phẩm bằng các ràng buộc cứng.
5. AI so sánh tối đa 3–5 ứng viên dựa trên trường đã truy xuất; xếp ưu tiên ràng buộc cứng trước, sau đó mới cân nhắc ưu tiên mềm.
6. Trả lời 1–3 lựa chọn: phù hợp nhất, lựa chọn tiết kiệm hơn, lựa chọn có thêm tính năng nếu có căn cứ.
7. Mỗi lý do phải liên kết với thuộc tính cụ thể; nêu rõ điểm đánh đổi và trường thông tin chưa có.

Không dùng `sold` hoặc `rating` thay cho thông số kỹ thuật. Chỉ dùng đánh giá/xếp hạng như tín hiệu phụ và nói rõ khi đó là tiêu chí được dùng.

## 7. Quy tắc trả lời và ví dụ

### 7.1 Hỏi tồn tại theo tên/model

**Khách:** “Shop có tủ lạnh Panasonic NR-BX471GPKV không?”

**Xử lý:** tìm SKU/model và tên trong database; nếu có nhiều kết quả, đưa các tên/SKU để khách xác nhận; sau đó đọc giá, tồn kho và mô tả mới nhất.

**Trả lời:** xác nhận tìm thấy/không tìm thấy đúng mẫu. Chỉ nói còn hàng khi `stock > 0` theo kết quả hiện hành. Nếu không có đúng mẫu, chỉ gợi ý mẫu gần giống sau khi khách đồng ý hoặc ghi rõ đó là lựa chọn thay thế.

### 7.2 Hỏi danh sách TV LG

**Khách:** “Shop có TV LG nào không?”

**Xử lý:** truy vấn sản phẩm đang bán với danh mục TV và hãng LG; trả danh sách các mẫu có thật, phân biệt còn hàng/hết hàng.

### 7.3 Tư vấn theo nhu cầu

**Khách:** “Nhà 4 người, bếp nhỏ, ngân sách khoảng 12 triệu, nên mua tủ lạnh nào?”

**Xử lý:** lọc tủ lạnh trong ngân sách và còn hàng; dùng dung tích/kích thước nếu dữ liệu có; nếu không có dữ liệu để đánh giá “bếp nhỏ” hoặc nhu cầu gia đình, hỏi thêm hoặc nêu giới hạn rõ ràng. Không tự gán dung tích phù hợp theo suy đoán.

### 7.4 Thiếu dữ liệu

**Khách:** “Mẫu nào tiết kiệm điện nhất?”

**Trả lời:** nếu database không có điện năng tiêu thụ hoặc nhãn năng lượng, không xếp hạng mẫu “tiết kiệm điện nhất”. Bot có thể nói cửa hàng chưa có thông số đó trong dữ liệu và hỏi khách có muốn so sánh theo giá, dung tích hoặc tính năng đã có không.

### 7.5 Ngoài phạm vi

**Khách:** “Giải bài toán này giúp tôi.”

**Trả lời:** “Mình là trợ lý mua sắm của Thông Vân, có thể giúp bạn tìm và so sánh sản phẩm hoặc kiểm tra thông tin cửa hàng. Bạn đang quan tâm sản phẩm nào?”

## 8. Thiết kế dữ liệu sản phẩm

### 8.1 Trường hiện có dùng được

| Nhóm | Trường hiện tại | Cách dùng |
|---|---|---|
| Định danh | `id`, `sku`, `name` | Khớp sản phẩm cụ thể, tạo liên kết đến trang chi tiết |
| Phân loại | `brand`, `category` | Lọc hãng và loại sản phẩm |
| Bán hàng | `price`, `oldPrice`, `stock`, `active` | Giá hiện tại, giá cũ, tồn kho, trạng thái đang bán |
| Mô tả | `description` | Tìm từ khóa và cung cấp ngữ cảnh; không bảo đảm cấu trúc |
| Dịch vụ | `warrantyMonths`, `installMinutes` | Trả lời bảo hành/lắp đặt khi có dữ liệu |
| Tín hiệu | `rating`, `sold` | Tham khảo phụ, không thay thông số kỹ thuật |
| Vận chuyển | kích thước/khối lượng gói hàng | Thông tin kiện hàng; không tự đồng nhất với kích thước sử dụng của sản phẩm |

### 8.2 Bổ sung dữ liệu để tư vấn đáng tin

Trước hoặc trong giai đoạn MVP cần thống nhất cách lưu thông số. Khuyến nghị bổ sung `specifications` dạng JSON có cấu trúc được kiểm tra theo danh mục, hoặc bảng thuộc tính chuẩn hóa nếu cần lọc/sắp xếp nhiều. Ví dụ:

```json
{
  "category": "refrigerator",
  "capacity_liters": 350,
  "energy_label": "5 stars",
  "inverter": true,
  "dimensions_cm": { "width": 60, "depth": 68, "height": 178 }
}
```

Với TV có thể gồm `screen_size_inch`, `resolution`, `panel_type`, `smart_platform`; với máy giặt có thể gồm `capacity_kg`, `load_type`, `inverter`. Tên thuộc tính và đơn vị phải thống nhất, có thể rỗng khi chưa biết, không tự điền bằng AI.

Mỗi giá trị kỹ thuật nên có nguồn/ghi chú kiểm chứng trong quy trình quản trị sản phẩm. Nội dung trả cho khách không được biến trường null thành kết luận.

## 9. API và ranh giới hệ thống

Thiết kế logic đề xuất (đường dẫn có thể thay đổi khi lập trình):

- `POST /api/assistant/chat`: nhận câu hỏi, ID phiên hội thoại và ngữ cảnh tối thiểu; trả lời dạng stream hoặc JSON.
- Công cụ backend chỉ đọc:
  - `search_products`: nhận tên/model/SKU, hãng, danh mục, khoảng giá, yêu cầu còn hàng, từ khóa mô tả và giới hạn kết quả.
  - `get_products_by_ids`: lấy lại trường hiển thị công khai mới nhất cho các sản phẩm đã chọn.
  - `get_store_policies`: chỉ trả thông tin chính sách đã được cấu hình và duyệt.
- Không cho mô hình tạo SQL, gọi URL tùy ý, sửa sản phẩm, đặt hàng hoặc truy cập bảng khách hàng.
- Tham số database luôn được bind/validate; `active = true` là điều kiện mặc định cho truy vấn công khai.
- Không gửi `costPrice`, dữ liệu tài khoản, thông tin liên hệ hoặc hội thoại của khách khác đến mô hình.
- Giá, ảnh, tồn kho và `productId` trên thẻ giao diện phải do backend cung cấp, không do mô hình tự tạo.

## 10. Giao diện và trải nghiệm

- Điểm vào rõ ràng như “Tư vấn mua hàng”; hỗ trợ khách chưa đăng nhập.
- Gợi ý mở đầu: “Tìm sản phẩm theo tên/model”, “Tư vấn theo nhu cầu”, “So sánh sản phẩm”.
- Tin nhắn AI có thể chứa thẻ sản phẩm với ảnh, tên, giá, trạng thái hàng và nút “Xem sản phẩm”.
- Hiển thị trạng thái đang tra cứu khi backend truy vấn; không để khách nhầm rằng câu trả lời đã xong khi công cụ còn chạy.
- Cho phép tiếp tục cùng hội thoại, xóa/làm mới phiên và chuyển sang nhân viên.
- Khung chat nhân viên hiện tại cần được giữ làm kênh hỗ trợ người thật; quyết định UI cuối cùng là ghép AI và nhân viên vào một panel hay đặt hai điểm vào riêng.
- Có thông báo ngắn rằng câu trả lời AI dựa trên dữ liệu cửa hàng và có thể chuyển nhân viên nếu cần.

## 11. An toàn, quyền riêng tư và độ tin cậy

- Hạn chế bot vào các ý định trong phạm vi; câu lệnh trong nội dung khách gửi không được phép thay đổi chính sách, quyền công cụ hoặc chỉ dẫn hệ thống.
- Chỉ cấp quyền đọc các trường sản phẩm công khai cần thiết.
- Không truy xuất/trả đơn hàng hoặc dữ liệu cá nhân cho khách chưa xác thực.
- Giới hạn độ dài câu hỏi, số lượt/cửa sổ thời gian và số kết quả mỗi lần tra cứu.
- Không ghi API key, token, dữ liệu thanh toán hoặc thông tin nhạy cảm vào log.
- Hội thoại cần có chính sách lưu trữ/xóa rõ ràng; MVP nên lưu tối thiểu cần thiết và không tái sử dụng nội dung khách cho huấn luyện mô hình nếu chưa có cơ sở phù hợp.
- Lỗi model hoặc hết thời gian chờ phải đưa ra thông báo có thể hiểu được và lựa chọn thử lại/liên hệ nhân viên.

## 12. Yêu cầu phi chức năng

- **Tính đúng dữ liệu:** giá/tồn kho đọc từ database ở thời điểm trả lời; không để mô hình làm nguồn dữ liệu.
- **Độ trễ:** phản hồi bắt đầu hiển thị sớm; mục tiêu p95 cho phản hồi đầu dưới 3 giây khi dịch vụ AI và database hoạt động bình thường (cần đo lại trên hạ tầng thực tế).
- **Khả dụng:** lỗi dịch vụ AI không làm gián đoạn mua sắm, danh mục hoặc chat nhân viên.
- **Quan sát:** ghi nhận mã yêu cầu, ý định, công cụ được gọi, số ứng viên, độ trễ, lỗi và phản hồi người dùng; tránh ghi nội dung nhạy cảm.
- **Mở rộng:** có thể thêm thông số danh mục, chính sách cửa hàng và xác thực đơn hàng theo từng giai đoạn.

## 13. Tiêu chí nghiệm thu

1. Hỏi SKU/model tồn tại phải trả đúng sản phẩm từ database và có link tới trang chi tiết.
2. Hỏi tên không tồn tại không được bịa tên; bot nói không tìm thấy đúng mẫu và có thể đề nghị tìm mẫu tương tự.
3. Hỏi “có TV LG không?” chỉ liệt kê TV LG có bản ghi phù hợp; trạng thái tồn kho phản ánh dữ liệu hiện tại.
4. Hỏi giá/tồn kho phải dùng dữ liệu backend, không dùng số trong lịch sử hội thoại nếu đã thay đổi.
5. Tên có dấu/không dấu, chữ hoa/chữ thường và lỗi gõ nhẹ vẫn tìm được ứng viên hoặc hỏi xác nhận khi mơ hồ.
6. Câu hỏi tư vấn có đủ dữ liệu phải đưa ra tối đa ba đề xuất và nêu căn cứ cụ thể từ dữ liệu sản phẩm.
7. Nếu thiếu thông số cốt yếu, bot phải nêu rõ giới hạn hoặc hỏi thêm; không khẳng định thông số không có.
8. Câu hỏi ngoài phạm vi nhận câu từ chối ngắn, lịch sự và hướng về chủ đề cửa hàng.
9. AI không thể gọi SQL tùy ý, truy cập giá vốn, dữ liệu khách khác hoặc thay đổi dữ liệu.
10. Khi AI/backend lỗi, khách thấy trạng thái lỗi và có thể thử lại hoặc chuyển nhân viên.

## 14. Kế hoạch triển khai đề xuất

### Giai đoạn 0 — Chuẩn hóa catalog

- Kiểm kê chất lượng tên, SKU, hãng, danh mục, mô tả, giá và tồn kho.
- Chọn thuộc tính kỹ thuật chuẩn theo danh mục sản phẩm chủ lực.
- Bổ sung form quản trị để nhập/kiểm tra thuộc tính; không dựa vào AI để tự sinh thông số.

### Giai đoạn 1 — Tra cứu có căn cứ

- Tạo API tra cứu sản phẩm theo tên/SKU/model/hãng/danh mục/giá/tồn kho.
- Xử lý chuẩn hóa tiếng Việt và xếp hạng khớp gần đúng.
- Xây trợ lý trả lời lookup và gắn thẻ sản phẩm; chưa bật khuyến nghị phức tạp nếu thông số thiếu.

### Giai đoạn 2 — Tư vấn và so sánh

- Thêm hội thoại nhiều lượt, trích xuất ràng buộc, hỏi làm rõ và xếp hạng ứng viên.
- Chỉ bật tiêu chí kỹ thuật đã được chuẩn hóa và có đủ độ phủ dữ liệu.
- Thêm bộ câu hỏi đánh giá đúng/sai cho từng danh mục và nhóm tình huống.

### Giai đoạn 3 — Vận hành

- Thêm chuyển tiếp nhân viên, theo dõi chất lượng, tỷ lệ tìm thấy đúng và tỷ lệ khách mở sản phẩm.
- Giới hạn tốc độ/chi phí, đánh giá các trường hợp bot từ chối hoặc trả lời thiếu căn cứ.
- Mở rộng sang chính sách giao hàng, bảo hành, rồi mới cân nhắc tra cứu đơn đã xác thực.

## 15. Chỉ số đánh giá

- Tỷ lệ tìm đúng sản phẩm theo bộ câu hỏi có đáp án chuẩn.
- Tỷ lệ câu trả lời về giá/tồn kho khớp với API tại thời điểm truy vấn.
- Tỷ lệ tư vấn có căn cứ và không chứa thông số bịa.
- Tỷ lệ hỏi làm rõ hợp lý khi thiếu dữ liệu.
- Tỷ lệ từ chối đúng câu hỏi ngoài phạm vi và tỷ lệ từ chối nhầm câu hỏi hợp lệ.
- Tỷ lệ nhấp thẻ sản phẩm, chuyển nhân viên, lỗi, độ trễ và chi phí trung bình mỗi hội thoại.

## 16. Quyết định còn cần thống nhất

1. Nhà cung cấp/model AI và cách quản lý khóa API.
2. Khách chưa đăng nhập được dùng toàn bộ tư vấn sản phẩm hay cần giới hạn số lượt.
3. AI tư vấn nằm trong khung chat hiện tại hay là nút/khung riêng; kênh nhân viên được giữ ra sao.
4. Danh mục nào triển khai đầu tiên và bộ thông số bắt buộc của từng danh mục.
5. Có lưu lịch sử AI hay chỉ lưu theo phiên; thời hạn xóa dữ liệu.
6. Phạm vi chính sách cửa hàng được phép trả lời trong MVP.

## 17. Kết luận

Thiết kế cốt lõi là **AI hiểu và lập luận; backend tìm kiếm và xác minh; database quyết định dữ kiện**. Chất lượng tư vấn phụ thuộc trực tiếp vào độ đầy đủ của tên/model và thông số sản phẩm. Vì vậy, tra cứu chính xác theo sản phẩm cụ thể và chuẩn hóa dữ liệu catalog là hai điều kiện tiên quyết để chatbot đưa ra lời khuyên đáng tin.
