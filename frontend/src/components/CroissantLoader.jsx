export default function CroissantLoader({ label }) {
  return (
    <div className="croissant-loader hidden-print" role="status" aria-live="polite">
      <div className="croissant-loader-art" aria-hidden="true">
        <svg className="croissant-pastry" width="100" height="84" viewBox="0 0 120 100" fill="none">
          <path d="M31 46C17 42 8 49 7 62c9-6 16-5 24 0ZM89 46c14-4 23 3 24 16-9-6-16-5-24 0Z" fill="#c88235" stroke="#995924" strokeWidth="2"/>
          <path d="M23 42c5-17 21-28 37-28s32 11 37 28l-8 25c-9-9-18-14-29-14s-20 5-29 14Z" fill="#edb667" stroke="#ac6a2d" strokeWidth="2" strokeLinejoin="round"/>
          <path d="m32 29 8 30m8-42 5 37m19-37-5 37m21-25-8 30" stroke="#c4843b" strokeWidth="5" strokeLinecap="round"/>
          <path d="m35 28 7 22m9-30 3 25m15-25-3 25m19-17-7 22" stroke="#ffe0a1" strokeWidth="3" strokeLinecap="round"/>
        </svg>
        <span className="croissant-shadow" />
      </div>
      <strong>Abriendo {label.toLocaleLowerCase('es')}…</strong>
      <span className="croissant-dots" aria-hidden="true"><i /><i /><i /></span>
    </div>
  );
}
