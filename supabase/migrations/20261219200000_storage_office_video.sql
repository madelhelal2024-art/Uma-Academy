-- File storage: Word, Excel and PowerPoint for everyone, and video and files
-- up to 50 MB for the administration (teachers stay at 4 MB, checked by the
-- academy server). Applied to noor-academy on 2026-12-19.
update storage.buckets
set file_size_limit = 52428800,
    allowed_mime_types = array[
      'image/png', 'image/jpeg', 'image/webp', 'application/pdf', 'text/html',
      'audio/mpeg', 'audio/wav', 'audio/mp4', 'video/mp4',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation'
    ]
where id = 'academy';
