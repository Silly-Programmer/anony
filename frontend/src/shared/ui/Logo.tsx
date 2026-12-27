/** The Chalk mark: crimson speech-bubble tile with a white # cutout. Decorative; pair with text or aria-label. */
export function Logo({ size = 32, className = "" }: { size?: number; className?: string }) {
    return (
        <svg viewBox="0 0 48 48" width={size} height={size} className={className} aria-hidden focusable="false">
            <path
                d="M4 4h40v31.5L31.5 44V35.5H4z"
                fill="var(--accent)"
            />
            {/* white # cutout */}
            <g fill="var(--bg)">
                <rect x="17" y="10" width="4.2" height="22" rx="0.6" />
                <rect x="27" y="10" width="4.2" height="22" rx="0.6" />
                <rect x="11" y="15.5" width="26" height="4.2" rx="0.6" />
                <rect x="11" y="23.5" width="26" height="4.2" rx="0.6" />
            </g>
        </svg>
    );
}