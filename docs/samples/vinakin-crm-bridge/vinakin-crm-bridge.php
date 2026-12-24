<?php
/**
 * Plugin Name: VinaKIN CRM Bridge (mẫu)
 * Description: Gửi sự kiện sang CRM ở chế độ nền. Tách khỏi plugin cổng đại lý.
 * Version: 0.1.0
 *
 * MẪU, CHƯA CHẠY THỬ TRÊN WORDPRESS. Thử trên bản staging trước.
 *
 * wp-config.php (không lưu trong bảng cài đặt, không đưa ra trình duyệt):
 *   define('VINAKIN_CRM_URL', 'https://crm.example.test/api/intake/web');
 *   define('VINAKIN_CRM_KEY_ID', 'romadio-1');
 *   define('VINAKIN_CRM_SECRET', '...');
 *   define('VINAKIN_CRM_QUEUE_KEY', '...'); // base64 của 32 byte ngẫu nhiên
 *
 * Cổng đại lý chỉ cần:
 *   vinakin_crm_dossier_changed($dossier_code, $revision);
 * và trả dữ liệu lúc gửi:
 *   add_filter('vinakin_crm_dossier_data', function ($none, $code) { return [...]; }, 10, 2);
 * Mọi thay đổi ở trường được gửi phải tăng revision.
 */
if (!defined('ABSPATH')) {
    exit;
}

const VINAKIN_CRM_RETRY_MINUTES = [1, 5, 30, 120, 720];
const VINAKIN_CRM_TTL = 86400;

function vinakin_crm_configured()
{
    foreach (['VINAKIN_CRM_URL', 'VINAKIN_CRM_KEY_ID', 'VINAKIN_CRM_SECRET'] as $name) {
        if (!defined($name) || constant($name) === '') {
            return false;
        }
    }
    return strpos(VINAKIN_CRM_URL, 'https://') === 0;
}

/** Trả 'done', 'retry' hoặc 'stop'. Ký đúng chuỗi body sẽ gửi. */
function vinakin_crm_post($body)
{
    if (!vinakin_crm_configured()) {
        return 'retry';
    }
    $timestamp = (string) time();
    $response = wp_remote_post(VINAKIN_CRM_URL, [
        'timeout' => 8,
        'redirection' => 0,
        'headers' => [
            'Content-Type' => 'application/json',
            'X-Vk-Key-Id' => VINAKIN_CRM_KEY_ID,
            'X-Vk-Timestamp' => $timestamp,
            'X-Vk-Signature' => 'v1=' . hash_hmac('sha256', $timestamp . '.' . $body, VINAKIN_CRM_SECRET),
        ],
        'body' => $body,
    ]);
    if (is_wp_error($response)) {
        return 'retry';
    }
    $status = (int) wp_remote_retrieve_response_code($response);
    if ($status === 200 || $status === 202) {
        return 'done';
    }
    return in_array($status, [400, 405, 409, 413], true) ? 'stop' : 'retry';
}

function vinakin_crm_body($type, $event_id, $occurred_at, array $data)
{
    return wp_json_encode([
        'schema' => '1',
        'event_id' => $event_id,
        'type' => $type,
        'occurred_at' => $occurred_at,
        'data' => $data,
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
}

/** Không ghi nội dung vào log: chỉ mã sự kiện. */
function vinakin_crm_failed($event_id, $reason)
{
    $failed = get_option('vinakin_crm_failed', []);
    $failed[$event_id] = ['reason' => $reason, 'at' => gmdate('c')];
    update_option('vinakin_crm_failed', array_slice($failed, -50, null, true), false);
    error_log('vinakin_crm ' . $reason . ' ' . $event_id);
    do_action('vinakin_crm_send_failed', $event_id, $reason);
}

add_action('admin_notices', function () {
    $count = count(get_option('vinakin_crm_failed', []));
    if ($count && current_user_can('manage_options')) {
        echo '<div class="notice notice-error"><p>' . esc_html("VinaKIN CRM: $count sự kiện không gửi được.") . '</p></div>';
    }
});

/* ---- Hồ sơ: hàng chờ chỉ giữ mã hồ sơ và phiên bản ---- */

function vinakin_crm_dossier_changed($dossier_code, $revision)
{
    wp_schedule_single_event(time(), 'vinakin_crm_dossier', [
        (string) $dossier_code,
        (int) $revision,
        wp_generate_uuid4(),
        gmdate('Y-m-d\TH:i:s\Z'),
        0,
    ]);
}

add_action('vinakin_crm_dossier', function ($code, $revision, $event_id, $occurred_at, $attempt) {
    $data = apply_filters('vinakin_crm_dossier_data', null, $code);
    if (!is_array($data) || !isset($data['revision'])) {
        vinakin_crm_failed($event_id, 'no_data');
        return;
    }
    $found = (int) $data['revision'];
    if ($found > $revision) {
        return; // Phiên bản mới hơn có sự kiện riêng.
    }
    // Cổng chưa lưu xong phiên bản này thì chờ lượt sau, không gửi dữ liệu cũ.
    $result = $found < $revision
        ? 'retry'
        : vinakin_crm_post(vinakin_crm_body('dossier.upserted', $event_id, $occurred_at, $data));
    if ($result === 'retry' && $attempt < count(VINAKIN_CRM_RETRY_MINUTES)) {
        wp_schedule_single_event(
            time() + VINAKIN_CRM_RETRY_MINUTES[$attempt] * 60,
            'vinakin_crm_dossier',
            [$code, $revision, $event_id, $occurred_at, $attempt + 1]
        );
    } elseif ($result !== 'done') {
        vinakin_crm_failed($event_id, $result === 'stop' ? 'rejected' : 'gave_up');
    }
}, 10, 5);

/* ---- Biểu mẫu có dữ liệu liên hệ: hàng chờ mã hóa, tối đa 24 giờ ---- */

function vinakin_crm_queue_key()
{
    $key = defined('VINAKIN_CRM_QUEUE_KEY') ? base64_decode(VINAKIN_CRM_QUEUE_KEY, true) : false;
    return $key !== false && strlen($key) === 32 ? $key : null;
}

/**
 * Gửi lead.submitted, dealer.requested hoặc consent.changed.
 * Chỉ báo "gửi thành công" cho khách khi hàm trả true (CRM đã nhận hoặc đã lưu hàng chờ).
 */
function vinakin_crm_send_personal($type, array $data)
{
    $event_id = wp_generate_uuid4();
    $body = vinakin_crm_body($type, $event_id, gmdate('Y-m-d\TH:i:s\Z'), $data);
    if ($body === false) {
        return false;
    }
    $key = vinakin_crm_queue_key();
    if ($key === null) {
        return vinakin_crm_post($body) === 'done';
    }
    $iv = random_bytes(12);
    $tag = '';
    $sealed = openssl_encrypt($body, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, $tag);
    if ($sealed === false) {
        return false;
    }
    $stored = add_option(
        'vinakin_crm_q_' . $event_id,
        ['expires' => time() + VINAKIN_CRM_TTL, 'blob' => base64_encode($iv . $tag . $sealed)],
        '',
        false
    );
    if (!$stored) {
        return false;
    }
    if (wp_schedule_single_event(time(), 'vinakin_crm_personal', [$event_id, 0]) === false) {
        delete_option('vinakin_crm_q_' . $event_id);
        return false;
    }
    return true;
}

add_action('vinakin_crm_personal', function ($event_id, $attempt) {
    $name = 'vinakin_crm_q_' . $event_id;
    $item = get_option($name);
    $key = vinakin_crm_queue_key();
    if (!is_array($item) || $key === null) {
        return;
    }
    $raw = base64_decode($item['blob']);
    $body = openssl_decrypt(substr($raw, 28), 'aes-256-gcm', $key, OPENSSL_RAW_DATA, substr($raw, 0, 12), substr($raw, 12, 16));
    $result = $body === false || $item['expires'] < time() ? 'stop' : vinakin_crm_post($body);
    if ($result === 'retry' && $attempt < count(VINAKIN_CRM_RETRY_MINUTES)) {
        wp_schedule_single_event(
            time() + VINAKIN_CRM_RETRY_MINUTES[$attempt] * 60,
            'vinakin_crm_personal',
            [$event_id, $attempt + 1]
        );
        return;
    }
    delete_option($name);
    if ($result !== 'done') {
        vinakin_crm_failed($event_id, $result === 'stop' ? 'rejected' : 'gave_up');
    }
}, 10, 2);

/** Xóa mục quá 24 giờ; $all = true thì xóa hết. */
function vinakin_crm_purge_queue($all, $reason)
{
    global $wpdb;
    $names = $wpdb->get_col($wpdb->prepare(
        "SELECT option_name FROM {$wpdb->options} WHERE option_name LIKE %s",
        $wpdb->esc_like('vinakin_crm_q_') . '%'
    ));
    foreach ($names as $name) {
        $item = get_option($name);
        if ($all || !is_array($item) || $item['expires'] < time()) {
            delete_option($name);
            vinakin_crm_failed(substr($name, strlen('vinakin_crm_q_')), $reason);
        }
    }
}

/* Dọn mục quá 24 giờ kể cả khi lịch gửi lại bị mất. */
add_action('vinakin_crm_purge', function () {
    vinakin_crm_purge_queue(false, 'expired');
});

add_action('init', function () {
    if (!wp_next_scheduled('vinakin_crm_purge')) {
        wp_schedule_event(time(), 'hourly', 'vinakin_crm_purge');
    }
});

/* Tắt plugin thì lịch dọn cũng dừng, nên xóa luôn hàng chờ có dữ liệu liên hệ. */
register_deactivation_hook(__FILE__, function () {
    vinakin_crm_purge_queue(true, 'deactivated');
    wp_clear_scheduled_hook('vinakin_crm_purge');
});
