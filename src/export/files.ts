import { NATIVE } from '../lib/platform'
import { native, type NativeFile } from '../native/bridge'

const toNative = (blob: Blob, name: string) =>
  new Promise<NativeFile>((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error)
    reader.onload = () =>
      resolve({ name, mime: blob.type.split(';')[0]!, data: String(reader.result).split(',')[1] ?? '' })
    reader.readAsDataURL(blob)
  })

/**
 * Hands a file to the user. False means they cancelled. On the web, true only means that the browser
 * was asked to download it; the Android app knows that the file has been written.
 */
export async function saveFile(blob: Blob, name: string): Promise<boolean> {
  if (NATIVE) return (await native.save(await toNative(blob, name))).saved
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return true
}

export const shareFile = async (blob: Blob, name: string) => native.share(await toNative(blob, name))
