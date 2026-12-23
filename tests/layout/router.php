<?php
// Test server router: answers the API with made-up data and serves real files for everything else.
// It never touches a database. The "scenario" cookie picks the data set.
if (!str_contains($_SERVER['REQUEST_URI'], 'api_postgres.php')) {
    return false;
}

header('Content-Type: application/json');

$scenario = $_COOKIE['scenario'] ?? 'normal';
$total = ['empty' => 0, 'normal' => 8, 'many' => 40, 'long' => 8][$scenario] ?? 8;
$names = ['Sample Patient One', 'Sample Patient Two', 'Maria Example Dela Cruz-Santos', 'Juan Test Villanueva', 'Ana Demo Reyes', 'Pedro Sample Bautista', 'Liza Test Fernandez', 'Carlo Demo Mendoza'];
$types = ['regular', 'senior', 'pwd', 'emergency', 'regular', 'senior', 'regular', 'regular'];
$philHealth = ['registered', 'not-registered', 'other-facility', 'no-philhealth'];
$long = str_repeat('Longname', 7) . 'Test';

$patients = [];
$history = [];
for ($i = 0; $i < $total; $i++) {
    $name = $scenario === 'long' ? $long : $names[$i % 8] . ($i >= 8 ? ' ' . ($i + 1) : '');
    $followUp = $i >= $total - 2;
    $patients[] = [
        'id' => "p$i",
        'name' => $name,
        'philHealthId' => sprintf('00-%09d-0', $i),
        'queueNumber' => $i + 1,
        'status' => $i === 0 ? 'serving' : ($followUp ? 'follow-up' : 'waiting'),
        'patientStatus' => $types[$i % 8],
        'type' => $types[$i % 8],
        'philHealthStatus' => $philHealth[$i % 4],
        'followUpStatus' => $followUp ? 'needs_lab' : 'none',
        'followUpReason' => $followUp ? 'Laboratory' : null,
        'priorityOrder' => $i + 1,
    ];
    $history[] = [
        'id' => "h$i",
        'name' => $name,
        'queueNumber' => $i + 1,
        'philHealthId' => sprintf('00-%09d-0', $i),
        'patientStatus' => $types[$i % 8],
        'philHealthStatus' => 'registered',
        'icdCode' => 'J00',
        'consultationDetails' => $scenario === 'long' ? $long : 'Sample notes for layout check only',
        'finishedAt' => '2026-11-02 03:04:05',
    ];
}

$prescriptions = [];
$library = [];
$messages = [];
if ($total > 0) {
    for ($i = 0; $i < 3; $i++) {
        $prescriptions[] = [
            'id' => "rx$i",
            'rxNumber' => "RX-TEST-000$i",
            'patientName' => $scenario === 'long' ? $long : $names[$i],
            'queueNumber' => $i + 1,
            'clinicalNotes' => $scenario === 'long' ? $long : 'Sample notes',
            'doctorName' => 'Doc. Test',
            'status' => $i === 2 ? 'printed' : 'active',
            'createdAt' => '2026-11-02 03:04:05',
            'printedAt' => $i === 2 ? '2026-11-02 04:04:05' : null,
        ];
    }
    for ($i = 0; $i < 2; $i++) {
        $library[] = [
            'id' => $i + 1,
            'title' => $scenario === 'long' ? $long : "Health Videos $i",
            'playlistId' => $scenario === 'long' ? 'PL' . $long : "PLtestplaylist$i",
            'playlistUrl' => 'https://www.youtube.com/playlist?list=PLtestplaylist' . $i,
            'addedAt' => '2026-11-02 03:04:05',
            'addedBy' => 'admin',
        ];
    }
    for ($i = 0; $i < 4; $i++) {
        $messages[] = [
            'id' => $i + 1,
            'senderRole' => $i % 2 ? 'admin' : 'doctor',
            'receiverRole' => $i % 2 ? 'doctor' : 'admin',
            'message' => $scenario === 'long' ? $long : "Sample message $i",
            'isRead' => true,
            'createdAt' => '2026-11-02 03:04:0' . $i,
        ];
    }
}

$videoConfig = [
    'id' => 1,
    'playlistId' => $total ? ($scenario === 'long' ? 'PL' . $long : 'PLtestplaylist0') : '',
    'playlistTitle' => $total ? ($scenario === 'long' ? $long : 'Health Videos 0') : '',
    'playlistUrl' => $total ? 'https://www.youtube.com/playlist?list=PLtestplaylist0' . ($scenario === 'long' ? $long : '') : '',
    'isEnabled' => $total > 0,
    'isPaused' => false,
    'commandSeq' => 0,
    'lastCommand' => null,
    'updatedAt' => '2026-11-02 03:04:05',
    'updatedBy' => 'admin',
];

echo json_encode([
    'success' => true,
    'state' => [
        'patients' => $patients,
        'nextQueueNumber' => $total + 1,
        'consultationHistory' => $history,
        'videoConfig' => $videoConfig,
    ],
    'messages' => $messages,
    'unreadCount' => 0,
    'prescriptions' => $prescriptions,
    'library' => $library,
    'videoConfig' => $videoConfig,
    'notifications' => [],
]);
return true;
