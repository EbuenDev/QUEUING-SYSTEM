<?php
// Runs the link reader without the network. Usage: php youtube-links.php '<json list of links>'
require __DIR__ . '/../../backend/youtube_links.php';

$pages = [
    '/@clinic' => '{"externalId":"UCabcdefghijklmnopqrstuv"}',
    '/c/clinic' => '{"externalId":"UCabcdefghijklmnopqrstuv"}',
    '/@clinic/live' => '<link rel="canonical" href="https://www.youtube.com/watch?v=LIVEvideo01">',
    '/channel/UCabcdefghijklmnopqrstuv/live' => '<link rel="canonical" href="https://www.youtube.com/watch?v=LIVEvideo01">',
    '/clip/UgkxTest' => '"videoDetails":{"videoId":"CLIPvideo01"}',
    '/playlist?list=PLabcdefgh12' => '"videoId":"PLAYvideo01" "videoId":"PLAYvideo02"',
    '/playlist?list=UUabcdefghijklmnopqrstuv' => '"videoId":"CHANvideo01" "videoId":"CHANvideo02"',
];
$fetch = fn (string $path): string => $pages[$path] ?? '';

echo json_encode(array_map(fn ($link) => extractYoutubePlaylistId($link, $fetch), json_decode($argv[1], true)));
