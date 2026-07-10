// =====================================================
// 前端上傳 API 呼叫
// 透過後端 /api/upload 上傳到 Supabase Storage（homework-photos bucket）
// 學生不用登入任何帳號
// =====================================================

export async function uploadHomework(studentId, file, source, { onProgress } = {}) {
  return new Promise((resolve, reject) => {
    const form = new FormData()
    form.append('file', file)
    form.append('studentId', studentId)
    form.append('source', source)

    const xhr = new XMLHttpRequest()
    xhr.open('POST', '/api/upload')

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) {
        onProgress(Math.round((e.loaded / e.total) * 100))
      }
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try { resolve(JSON.parse(xhr.responseText)) }
        catch { reject(new Error('回應格式錯誤')) }
      } else {
        let msg = `上傳失敗 (HTTP ${xhr.status})`
        try {
          const err = JSON.parse(xhr.responseText)
          msg = err.detail || err.error || msg
        } catch { /* not JSON */ }
        reject(new Error(msg))
      }
    }
    xhr.onerror   = () => reject(new Error('網路錯誤，請檢查連線'))
    xhr.ontimeout = () => reject(new Error('上傳逾時'))
    xhr.send(form)
  })
}

// 健康檢查（除錯用）
export async function checkUploadApi() {
  const res = await fetch('/api/health')
  return res.json()
}
