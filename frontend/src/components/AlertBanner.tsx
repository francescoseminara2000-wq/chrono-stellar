import React from 'react';
import { useAppState } from '../store/useAppState';
import { Megaphone, X, Eye } from 'lucide-react';

export const AlertBanner = () => {
    const { settings } = useAppState();
    const [isVisible, setIsVisible] = React.useState(true);

    const showAnnouncement = Boolean(settings?.announcementActive && settings?.announcementText && isVisible);
    const showShowcase = Boolean(settings?.showcaseMode);

    if (!showAnnouncement && !showShowcase) {
        return null;
    }

    return (
        <>
            {showShowcase && (
                <div className="bg-gradient-to-r from-slate-800 via-slate-900 to-slate-800 text-white px-4 py-2 flex items-center justify-center relative z-[61] border-b border-white/10">
                    <div className="flex items-center justify-center gap-2">
                        <Eye size={15} className="shrink-0 text-amber-400" />
                        <p className="text-xs sm:text-sm font-semibold text-center">
                            Modalità Vetrina attiva: è possibile consultare il catalogo, ma gli acquisti sono temporaneamente sospesi.
                        </p>
                    </div>
                </div>
            )}
            {showAnnouncement && (
                <div className="bg-gradient-to-r from-amber-500 to-amber-600 text-white px-4 py-2 flex items-center justify-between relative z-[60]">
                    <div className="flex items-center justify-center w-full gap-2">
                        <Megaphone size={16} className="shrink-0" />
                        <p className="text-sm font-semibold truncate text-center">{settings?.announcementText}</p>
                    </div>
                    <button
                        onClick={() => setIsVisible(false)}
                        className="absolute right-4 p-1 hover:bg-white/20 rounded-full transition-colors"
                        aria-label="Chiudi avviso"
                    >
                        <X size={16} />
                    </button>
                </div>
            )}
        </>
    );
};
