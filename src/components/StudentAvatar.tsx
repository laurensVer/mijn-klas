import { colorForText, swatch } from '../lib/colors'
import type { Student } from '../lib/types'
import { cx } from './ui'

const SIZES = {
  xs: 'size-7 text-xs rounded-lg',
  sm: 'size-9 text-sm rounded-xl',
  md: 'size-12 text-lg rounded-2xl',
  lg: 'size-16 text-2xl rounded-2xl',
  card: 'size-13 text-xl rounded-2xl sm:size-16 sm:text-2xl',
  xl: 'size-24 text-4xl rounded-3xl',
}

export function initials(s: Pick<Student, 'first_name' | 'last_name'>): string {
  const a = s.first_name.trim()[0] ?? '?'
  const b = s.last_name?.trim()[0] ?? ''
  return (a + b).toUpperCase()
}

export function fullName(s: Pick<Student, 'first_name' | 'last_name'>): string {
  return [s.first_name, s.last_name].filter(Boolean).join(' ')
}

export function StudentAvatar({
  student,
  size = 'md',
  className,
}: {
  student: Pick<Student, 'first_name' | 'last_name' | 'avatar_emoji' | 'avatar_color' | 'photo'>
  size?: keyof typeof SIZES
  className?: string
}) {
  const sw = swatch(student.avatar_color ?? colorForText(student.first_name))
  if (student.photo) {
    return (
      <img
        src={student.photo}
        alt=""
        className={cx('shrink-0 object-cover ring-2 ring-white', SIZES[size], className)}
        draggable={false}
      />
    )
  }
  return (
    <span
      className={cx('grid shrink-0 select-none place-items-center font-extrabold ring-2 ring-white', SIZES[size], className)}
      style={{ backgroundColor: sw.bg, color: sw.fg }}
      aria-hidden="true"
    >
      {student.avatar_emoji ? <span className="leading-none">{student.avatar_emoji}</span> : initials(student)}
    </span>
  )
}
