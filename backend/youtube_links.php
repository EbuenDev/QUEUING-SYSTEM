<?php
// Turns any link copied from YouTube into something the waiting room can play:
// one video ID, several IDs separated by commas, a playlist ID, or "video:<url>" for a video file.

// Reads one page of youtube.com. Only the path comes from the user, so this can never open another site.
function fetchYoutubePage(string $path): string {
    $ch = curl_init('https://www.youtube.com' . $path);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_USERAGENT => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        CURLOPT_CONNECTTIMEOUT => 3,
        CURLOPT_TIMEOUT => 8,
    ]);
    $html = curl_exec($ch);
    $ok = curl_getinfo($ch, CURLINFO_HTTP_CODE) === 200;
    if (!$ok) {
        error_log('Could not read YouTube page ' . $path . ': ' . curl_error($ch));
    }
    return $ok ? (string) $html : '';
}

// Up to 50 videos of a playlist, which keeps the player link short enough.
function fetchPlaylistVideoIds(string $playlistId, callable $fetch): array {
    preg_match_all('/"videoId":"([\w-]{11})"/', $fetch('/playlist?list=' . $playlistId), $matches);
    return array_slice(array_values(array_unique($matches[1])), 0, 50);
}

function extractYoutubePlaylistId(string $link, ?callable $fetch = null): ?string {
    $fetch ??= 'fetchYoutubePage';
    $input = trim($link);

    // Embed code: use the address inside it.
    if (preg_match('/src=["\']([^"\']+)["\']/i', $input, $m)) {
        $input = html_entity_decode($m[1]);
    }

    // Video files that are not on YouTube
    if (strpos($input, 'video:') === 0) {
        return $input;
    }
    if (preg_match('#^https?://[^\s<>"\'()]+\.(mp4|webm|ogg|mov|m4v)(\?[^\s<>"\'()]*)?$#i', $input)) {
        return 'video:' . $input;
    }

    // Several links or IDs pasted together
    $parts = preg_split('/[\s,|]+/', $input, -1, PREG_SPLIT_NO_EMPTY);
    if (count($parts) > 1) {
        $ids = array_filter(array_map('youtubeVideoId', $parts));
        return $ids ? implode(',', array_unique($ids)) : null;
    }

    // Share links that carry the real link inside them
    if (preg_match('#youtube\.com/(?:attribution_link|redirect)\?(?:.*&)?(?:u|q)=([^&]+)#i', $input, $m)) {
        $inner = urldecode($m[1]);
        $input = $inner[0] === '/' ? 'https://www.youtube.com' . $inner : $inner;
    }

    $videoId = youtubeVideoId($input);

    // A playlist, as a link or as an ID. "VL" is only added by YouTube Music.
    if (preg_match('/[?&]list=([\w-]+)/', $input, $m) || preg_match('/^((?:VL)?(?:PL|UU|FL|RD|OL|TL)[\w-]{8,})$/', $input, $m)) {
        $listId = preg_replace('/^VL/', '', $m[1]);
        // Mixes (RD) and personal lists cannot be embedded, so play the video the link was copied from.
        if (preg_match('/^RD(?:MM|AMVM)?([\w-]{11})$/', $listId, $mix)) {
            return $videoId ?? $mix[1];
        }
        if (preg_match('/^(WL|LL|LM|RD)/', $listId)) {
            return $videoId;
        }
        $ids = fetchPlaylistVideoIds($listId, $fetch);
        if ($videoId !== null) {
            $ids = in_array($videoId, $ids, true) ? array_unique(array_merge([$videoId], $ids)) : [$videoId];
        }
        return $ids ? implode(',', $ids) : $listId;
    }

    if ($videoId !== null) {
        return $videoId;
    }

    if (!preg_match('#^(?:https?://)?(?:[a-z]+\.)?youtube\.com(/[^?\#]*)(?:\?([^\#]*))?#i', $input, $m)) {
        return null;
    }
    $path = rtrim($m[1], '/');
    parse_str($m[2] ?? '', $query);

    if (preg_match('#^/clip/[\w-]+$#', $path)) {
        return preg_match('/"videoId":"([\w-]{11})"/', $fetch($path), $v) ? $v[1] : null;
    }

    // Channels: their live video, or else their uploads
    if ($path === '/embed/live_stream' && preg_match('/^UC[\w-]{22}$/', (string) ($query['channel'] ?? ''))) {
        $path = '/channel/' . $query['channel'] . '/live';
    }
    if (!preg_match('#^(/@[^/]+|/(?:channel|c|user)/[^/]+)(/live)?(?:/.*)?$#', $path, $m)) {
        return null;
    }
    if (!empty($m[2])) {
        return preg_match('#<link rel="canonical" href="https://www\.youtube\.com/watch\?v=([\w-]{11})"#', $fetch($m[1] . '/live'), $v) ? $v[1] : null;
    }
    if (!preg_match('#^/channel/(UC[\w-]{22})$#', $m[1], $c) && !preg_match('/"externalId":"(UC[\w-]{22})"/', $fetch($m[1]), $c)) {
        return null;
    }
    // YouTube keeps every channel's uploads in a playlist with the same ID, starting with UU.
    $uploads = 'UU' . substr($c[1], 2);
    $ids = fetchPlaylistVideoIds($uploads, $fetch);
    return $ids ? implode(',', $ids) : $uploads;
}

// The video ID in a single link, or null. "videoseries" and "live_stream" only look like IDs.
function youtubeVideoId(string $link): ?string {
    if (preg_match('/^[\w-]{11}$/', $link)
        || preg_match('/youtube\.com\/.*[?&]vi?=([\w-]{11})(?![\w-])/i', $link, $m)
        || preg_match('#(?:youtu\.be|youtube(?:-nocookie)?\.com/(?:live|shorts|embed|v|e|vi|watch))/(?!videoseries|live_stream)([\w-]{11})(?![\w-])#i', $link, $m)) {
        return $m[1] ?? $link;
    }
    return null;
}
