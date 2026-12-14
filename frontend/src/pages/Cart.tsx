import { Link } from 'react-router-dom';
import { Eye } from 'lucide-react';
import { CartSummary } from '../components/CartSummary';
import { useAppState } from '../store/useAppState';

export const Cart = () => {
    const showcaseMode = useAppState((state) => state.settings?.showcaseMode);

    if (showcaseMode) {
        return (
            <div className="max-w-3xl mx-auto px-4 py-12 md:py-20">
                <div className="bg-white rounded-3xl p-8 md:p-12 shadow-sm border border-gray-100 text-center">
                    <div className="w-16 h-16 bg-amber-100 text-amber-600 rounded-2xl flex items-center justify-center mx-auto mb-5">
                        <Eye size={32} />
                    </div>
                    <h1 className="font-script text-3xl md:text-4xl text-nature-900 mb-3">Modalità Vetrina Attiva</h1>
                    <p className="text-gray-600 text-sm md:text-base mb-8">
                        Gli acquisti online sono temporaneamente sospesi. Puoi consultare liberamente tutto il nostro catalogo prodotti.
                    </p>
                    <Link
                        to="/shop"
                        className="inline-block bg-nature-900 text-white font-bold px-8 py-3.5 rounded-xl hover:bg-nature-800 transition-colors shadow-lg"
                    >
                        Sfoglia il Catalogo
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <div className="max-w-7xl mx-auto px-4 py-8 md:py-12">
            <h1 className="font-script text-3xl md:text-5xl mb-6 md:mb-8 text-nature-900">Il Tuo Carrello</h1>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                <div className="md:col-span-2">
                    <CartSummary />
                </div>
                <div className="bg-nature-50 p-6 rounded-2xl h-fit">
                    <h3 className="font-bold text-xl mb-4 text-nature-900">Riepilogo</h3>
                    <p className="text-gray-600 mb-6 text-sm">Procedi al checkout per scegliere tra ritiro in negozio o consegna a domicilio.</p>
                    <Link to="/checkout" className="block w-full text-center bg-nature-900 text-white font-bold py-3 rounded-xl hover:bg-nature-800 transition-colors shadow-lg">
                        Vai alla Cassa
                    </Link>
                </div>
            </div>
        </div>
    );
};
