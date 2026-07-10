# Sprint 1 Teacher Auth + Student CRUD — Manual Test Commands

## 環境設定

```bash
BASE_URL=http://localhost:3000
PASSWORD=your_password_here   # 與 .env TEACHER_PASSWORD 相同
TOKEN=""                       # login 後填入
```

---

## 測試流程（依序執行）

```bash
# 1. Login 取得 token
TOKEN=$(curl -s -X POST "$BASE_URL/api/teacher/login" \
  -H "Content-Type: application/json" \
  -d '{"password":"'"$PASSWORD"'"}' | jq -r .token)
echo "TOKEN=$TOKEN"

# 2. 新增學生「測試B」
curl -s -X POST "$BASE_URL/api/students" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"測試B","class_name":"三年一班"}' | jq .

# 3. 列出所有 active 學生（確認測試B 在列表中）
curl -s "$BASE_URL/api/students" \
  -H "Authorization: Bearer $TOKEN" | jq .

# 4. 修改 class_name
curl -s -X PATCH "$BASE_URL/api/students/測試B" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"class_name":"四年二班"}' | jq .

# 5. 軟刪除
curl -s -X DELETE "$BASE_URL/api/students/測試B" \
  -H "Authorization: Bearer $TOKEN" | jq .

# 6. 一般列表（測試B 應消失）
curl -s "$BASE_URL/api/students" \
  -H "Authorization: Bearer $TOKEN" | jq .

# 7. 含非 active（測試B 應出現，is_active: false）
curl -s "$BASE_URL/api/students?include_inactive=true" \
  -H "Authorization: Bearer $TOKEN" | jq "[.students[] | select(.id==\"測試B\")]"
```

---

## 1. POST /api/teacher/login

### 成功
```bash
curl -s -X POST "$BASE_URL/api/teacher/login" \
  -H "Content-Type: application/json" \
  -d '{"password":"'"$PASSWORD"'"}' | jq .
# 預期: { "ok": true, "token": "<password>" }
```

### 錯誤：密碼錯誤
```bash
curl -s -X POST "$BASE_URL/api/teacher/login" \
  -H "Content-Type: application/json" \
  -d '{"password":"wrongpassword"}' | jq .
# 預期: 401 { "error": "wrong_password" }
```

### 錯誤：缺少 password 欄位
```bash
curl -s -X POST "$BASE_URL/api/teacher/login" \
  -H "Content-Type: application/json" \
  -d '{}' | jq .
# 預期: 400 { "error": "password_required" }
```

---

## 2. GET /api/students

### 成功：列出 active 學生
```bash
curl -s "$BASE_URL/api/students" \
  -H "Authorization: Bearer $TOKEN" | jq .
# 預期: { "students": [ { "id": "...", "class_name": ..., "is_active": true, ... } ] }
```

### 成功：含軟刪除
```bash
curl -s "$BASE_URL/api/students?include_inactive=true" \
  -H "Authorization: Bearer $TOKEN" | jq .
```

### 錯誤：未帶 token
```bash
curl -s "$BASE_URL/api/students" | jq .
# 預期: 401 { "error": "unauthorized" }
```

### 錯誤：token 錯誤
```bash
curl -s "$BASE_URL/api/students" \
  -H "Authorization: Bearer wrongtoken" | jq .
# 預期: 401 { "error": "unauthorized" }
```

---

## 3. POST /api/students

### 成功：新增學生（含 class_name）
```bash
curl -s -X POST "$BASE_URL/api/students" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"測試B","class_name":"三年一班"}' | jq .
# 預期: 201 { "student": { "id": "測試B", ... }, "was_revived": false }
```

### 成功：新增學生（不含 class_name）
```bash
curl -s -X POST "$BASE_URL/api/students" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"測試C"}' | jq .
# 預期: 201 { "student": { "id": "測試C", "class_name": null, ... }, "was_revived": false }
```

### 成功：復活已軟刪除的學生
```bash
# 先刪除
curl -s -X DELETE "$BASE_URL/api/students/測試B" \
  -H "Authorization: Bearer $TOKEN" | jq .
# 再新增同名
curl -s -X POST "$BASE_URL/api/students" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"測試B","class_name":"五年一班"}' | jq .
# 預期: 201 { "student": { ... "is_active": true }, "was_revived": true }
```

### 錯誤：學生已存在（is_active=true）
```bash
curl -s -X POST "$BASE_URL/api/students" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"測試B"}' | jq .
# 預期: 409 { "error": "student_exists" }
```

### 錯誤：name 為空
```bash
curl -s -X POST "$BASE_URL/api/students" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"  "}' | jq .
# 預期: 400 { "error": "name is required" }

curl -s -X POST "$BASE_URL/api/students" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}' | jq .
# 預期: 400 { "error": "name is required" }
```

---

## 4. PATCH /api/students/:id

### 成功：更新 class_name
```bash
curl -s -X PATCH "$BASE_URL/api/students/測試B" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"class_name":"四年二班"}' | jq .
# 預期: { "student": { "id": "測試B", "class_name": "四年二班", ... } }
```

### 成功：清空 class_name
```bash
curl -s -X PATCH "$BASE_URL/api/students/測試B" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"class_name":null}' | jq .
# 預期: { "student": { "class_name": null, ... } }
```

### 錯誤：嘗試改名（v1 不支援）
```bash
curl -s -X PATCH "$BASE_URL/api/students/測試B" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"新名字"}' | jq .
# 預期: 400 { "error": "rename_not_supported_in_v1" }
```

### 錯誤：body 沒有任何欄位
```bash
curl -s -X PATCH "$BASE_URL/api/students/測試B" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}' | jq .
# 預期: 400 { "error": "at least one field (class_name) required" }
```

### 錯誤：id 不存在
```bash
curl -s -X PATCH "$BASE_URL/api/students/不存在的學生" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"class_name":"三年一班"}' | jq .
# 預期: 404 { "error": "student not found" }
```

---

## 5. DELETE /api/students/:id（軟刪除）

### 成功：軟刪除
```bash
curl -s -X DELETE "$BASE_URL/api/students/測試B" \
  -H "Authorization: Bearer $TOKEN" | jq .
# 預期: { "ok": true }

# 確認 is_active 變 false
curl -s "$BASE_URL/api/students?include_inactive=true" \
  -H "Authorization: Bearer $TOKEN" | jq "[.students[] | select(.id==\"測試B\")]"
# 預期: [{ "id": "測試B", "is_active": false, ... }]
```

### 錯誤：id 不存在
```bash
curl -s -X DELETE "$BASE_URL/api/students/不存在的學生" \
  -H "Authorization: Bearer $TOKEN" | jq .
# 預期: 404 { "error": "student not found" }
```

---

## Health check

```bash
curl -s "$BASE_URL/api/health" | jq .
# 預期: { "ok": true, "time": "..." }
```
