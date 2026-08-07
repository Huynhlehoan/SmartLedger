# PocketBase Schema — Tạp Hoá Sổ Nợ

## Cách setup

1. Tải PocketBase: https://pocketbase.io/docs/
2. Chạy: `./pocketbase serve`
3. Mở: http://127.0.0.1:8090/_/
4. Tạo các collections theo schema dưới đây

## Collections

### 1. `customers` (khách hàng)
| Field | Type | Required |
|-------|------|----------|
| name  | text | ✅ |
| phone | text | ❌ |
| note  | text | ❌ |

### 2. `transactions` (giao dịch mua nợ)
| Field        | Type     | Required | Ghi chú |
|--------------|----------|----------|---------|
| customer     | relation → customers | ✅ | |
| amount       | number   | ✅ | đơn vị: nghìn đồng |
| day_of_week  | text     | ✅ | T2/T3/T4/T5/T6/T7/CN |
| week_start   | date     | ✅ | ngày thứ 2 đầu tuần |
| note         | text     | ❌ | ghi chú thêm |
| scan_log     | relation → scan_logs | ❌ | từ lần scan nào |

### 3. `payments` (tiền trả)
| Field      | Type     | Required |
|------------|----------|----------|
| customer   | relation → customers | ✅ |
| amount     | number   | ✅ |
| paid_date  | date     | ✅ |
| note       | text     | ❌ |

### 4. `scan_logs` (lịch sử scan ảnh)
| Field        | Type | Required |
|--------------|------|----------|
| image        | file | ✅ |
| raw_ai_output| json | ✅ |
| week_start   | date | ✅ |
| confirmed    | bool | ✅ |
