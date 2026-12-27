import { PageHeader } from '../../ui/bits'
import { AndroidDownload } from './AndroidDownload'
import { release } from './release'

export default function AndroidPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title="AruSaku untuk Android" back="/tentang" />
      {release ? (
        <AndroidDownload heading={false} />
      ) : (
        <p>Aplikasi Android belum tersedia. Versi web ini bisa dipasang lewat menu browser di ponselmu.</p>
      )}
    </div>
  )
}
