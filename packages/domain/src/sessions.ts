export const qaSessionStatuses = ['scheduled', 'completed', 'cancelled'] as const;
export type QaSessionStatus = (typeof qaSessionStatuses)[number];

export type QaSessionTransitionAction = 'reschedule' | 'complete' | 'cancel';

const VN_DATE_FORMAT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function vietnamDateKey(date: Date): string {
  return VN_DATE_FORMAT.format(date);
}

export const QA_SESSION_INVALID_TIME = 'QA_SESSION_INVALID_TIME';

const MIN_DURATION_MS = 15 * 60_000;
const MAX_DURATION_MS = 8 * 60 * 60_000;

/**
 * Validate khung giờ phiên QA phía nghiệp vụ (đặc tả §2.2): bắt đầu ở tương lai,
 * thời lượng 15 phút–8 giờ theo bước 15 phút, không vượt nửa đêm giờ Việt Nam.
 * Kết thúc đúng 00:00 được coi là cuối ngày trước đó.
 */
export function getQaSessionTimeError(startsAt: Date, endsAt: Date, now: Date): string | null {
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
    return QA_SESSION_INVALID_TIME;
  }
  if (startsAt.getTime() <= now.getTime()) return QA_SESSION_INVALID_TIME;
  const duration = endsAt.getTime() - startsAt.getTime();
  if (duration < MIN_DURATION_MS || duration > MAX_DURATION_MS) return QA_SESSION_INVALID_TIME;
  const onStep = (date: Date) =>
    date.getMinutes() % 15 === 0 && date.getSeconds() === 0 && date.getMilliseconds() === 0;
  if (!onStep(startsAt) || !onStep(endsAt)) return QA_SESSION_INVALID_TIME;

  const endForDayCheck = endsAt.getTime() - 1;
  if (vietnamDateKey(startsAt) !== vietnamDateKey(new Date(endForDayCheck))) {
    return QA_SESSION_INVALID_TIME;
  }
  return null;
}

/** Hai khoảng có giao nhau thực sự không (chạm đầu-cuối nhau không tính trùng). */
export function qaSessionTimesOverlap(
  aStartsAt: Date,
  aEndsAt: Date,
  bStartsAt: Date,
  bEndsAt: Date,
): boolean {
  return aStartsAt.getTime() < bEndsAt.getTime() && aEndsAt.getTime() > bStartsAt.getTime();
}

/** Máy trạng thái phiên: chỉ phiên đang xếp lịch mới đổi lịch/hoàn tất/hủy được. */
export function canTransitionQaSession(
  status: QaSessionStatus,
  action: QaSessionTransitionAction,
): boolean {
  void action;
  return status === 'scheduled';
}

/** Ghi chú sửa được ở phiên scheduled/completed; phiên cancelled đóng băng. */
export function canEditQaSessionNote(status: QaSessionStatus): boolean {
  return status === 'scheduled' || status === 'completed';
}
