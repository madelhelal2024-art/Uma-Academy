-- HTML lessons and audio (listening questions, audio lessons) join images and
-- PDFs. The file route still checks each file's bytes and who may read it.
update storage.buckets
set allowed_mime_types = array[
  'image/png','image/jpeg','image/webp','application/pdf',
  'text/html','audio/mpeg','audio/wav','audio/mp4'
]
where id = 'academy';
