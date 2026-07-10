import { useCallback } from 'react'

export function useTTS() {
  const speak = useCallback((text, options = {}) => {
    if (!window.speechSynthesis) return
    window.speechSynthesis.cancel()
    const utt = new SpeechSynthesisUtterance(text)
    utt.lang  = options.lang  || 'zh-TW'
    utt.rate  = options.rate  || 1.0
    utt.pitch = options.pitch || 1.0
    utt.volume = options.volume ?? 1.0
    window.speechSynthesis.speak(utt)
  }, [])

  const stop = useCallback(() => {
    if (window.speechSynthesis) window.speechSynthesis.cancel()
  }, [])

  return { speak, stop }
}
