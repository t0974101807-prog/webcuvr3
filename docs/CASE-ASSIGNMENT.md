# Vòng quay phân chia hồ sơ

Quản trị viên, giám đốc, phó giám đốc, quản lý, trưởng phòng và kiểm soát viên có thể mở **Vòng quay phân chia hồ sơ** trong ERP để chọn hồ sơ và phân đồng thời một luật sư cùng một chuyên viên pháp lý.

- Hồ sơ có thể được lọc theo lĩnh vực và tìm theo mã, tên vụ việc, khách hàng hoặc người phụ trách.
- Có thể chọn thủ công, chọn tất cả hồ sơ đang lọc, hoặc lấy ngẫu nhiên một số hồ sơ chưa có người phụ trách.
- Mỗi lượt hỗ trợ tối đa 250 hồ sơ; API cũng kiểm tra giới hạn này trước khi ghi.
- Thứ tự phân bổ hỗ trợ xếp theo lĩnh vực hoặc xáo trộn ngẫu nhiên.
- Chế độ theo lĩnh vực chỉ ghép hồ sơ với nhân sự có lĩnh vực chuyên môn trùng khớp. Trong nhóm phù hợp, hệ thống ưu tiên người có ít hồ sơ đang phụ trách hơn và xoay vòng khi tải bằng nhau. Nếu không có chuyên môn trùng khớp, hệ thống dùng nhóm nhân sự đủ điều kiện và đánh dấu cảnh báo trong kết quả.
- Chế độ ngẫu nhiên chọn độc lập luật sư và chuyên viên từ các tài khoản nội bộ có vai trò `lawyer` và `specialist`.
- Mỗi lần phân công cập nhật `mainAssignee` (luật sư), `assignee2` (chuyên viên) và danh sách nhân sự liên quan để cả hai người có thể truy cập hồ sơ. Hồ sơ, audit và round-robin được ghi trong các transaction của database chính và database domain; lỗi câu lệnh trong batch sẽ rollback các thay đổi trong batch và chỉ sau khi commit mới phát sự kiện cập nhật. SQLite không cung cấp commit nguyên tử xuyên nhiều file database nếu tiến trình/máy chủ bị dừng đột ngột đúng giữa các lần commit.
- Chọn hồ sơ đã có người phụ trách sẽ thay luật sư/chuyên viên chính hiện tại; các nhân sự liên quan khác được giữ lại. Giao diện yêu cầu xác nhận trước khi ghi.

Để đưa nhân sự vào nhóm phân công, tài khoản phải là nội bộ (`account_type=INTERNAL`), có vai trò phù hợp và khai báo lĩnh vực trong `practice_areas`. Tên lĩnh vực cần tương ứng với lĩnh vực trên hồ sơ để ghép chính xác.
