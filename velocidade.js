// Sensação de velocidade: lógica pura (ETA de upload, reconciliação
// otimista e estado de seguir), separada do DOM para ser testável em Node.
(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root) root.VibeVelocidade = api;
})(typeof window !== 'undefined' ? window : null, function () {
    function idTemporario(prefixo) {
        return `${prefixo}-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
    }

    // Texto de ETA arredondado de propósito: precisão falsa irrita mais
    // do que ajuda quando a rede oscila.
    function formatarEta(segundos) {
        if (!Number.isFinite(segundos) || segundos < 0) return null;
        if (segundos < 5) return 'quase lá';
        if (segundos < 60) {
            const arredondado = Math.max(5, Math.round(segundos / 5) * 5);
            return `~${arredondado}s restantes`;
        }
        const minutos = Math.floor(segundos / 60);
        const resto = Math.round((segundos % 60) / 15) * 15;
        if (resto === 60) return `~${minutos + 1}min restantes`;
        return resto ? `~${minutos}min ${resto}s restantes` : `~${minutos}min restantes`;
    }

    // Mede a taxa de upload com média móvel exponencial e estima o tempo
    // restante. Só estima depois de ~1s de envio para não chutar no início.
    function criarMedidorEta({ agora = () => Date.now(), alfa = 0.25 } = {}) {
        let inicio = null;
        let ultimoInstante = null;
        let ultimoCarregado = 0;
        let taxa = null; // bytes por segundo, suavizada

        return {
            registrar(carregado, total) {
                const instante = agora();
                if (inicio === null) {
                    inicio = instante;
                    ultimoInstante = instante;
                    ultimoCarregado = carregado;
                } else {
                    const dt = (instante - ultimoInstante) / 1000;
                    if (dt >= 0.25 && carregado > ultimoCarregado) {
                        const taxaInstantanea = (carregado - ultimoCarregado) / dt;
                        taxa = taxa === null ? taxaInstantanea : taxa + alfa * (taxaInstantanea - taxa);
                        ultimoInstante = instante;
                        ultimoCarregado = carregado;
                    }
                }
                const percent = total > 0 ? Math.min(100, (carregado / total) * 100) : 0;
                let etaSegundos = null;
                if (taxa > 0 && instante - inicio >= 1000 && carregado < total) {
                    etaSegundos = Math.min(3600, (total - carregado) / taxa);
                }
                return { percent, etaSegundos, etaTexto: formatarEta(etaSegundos) };
            },
        };
    }

    // Substitui o item otimista (id temporário) pelo item do servidor, no
    // mesmo lugar da lista. Se o item do servidor já estiver na lista
    // (ex.: polling chegou antes da resposta), só remove o temporário —
    // nunca duplica. Se o temporário já saiu da lista, não mexe em nada.
    function reconciliarOtimista(lista, idTemporarioItem, itemServidor) {
        const indiceTemp = lista.findIndex(item => String(item.id) === String(idTemporarioItem));
        if (indiceTemp === -1) return [...lista];
        const jaExiste = itemServidor?.id != null
            && lista.some((item, indice) => indice !== indiceTemp && String(item.id) === String(itemServidor.id));
        const resultado = [...lista];
        if (jaExiste) resultado.splice(indiceTemp, 1);
        else resultado[indiceTemp] = itemServidor;
        return resultado;
    }

    // Estado otimista do botão Seguir: o que mostrar na hora do clique,
    // antes da resposta. Conta privada vira "Solicitado" e não soma
    // seguidor; deixar de seguir "Solicitado" também não mexe no contador.
    function estadoSeguirOtimista(rotuloAtual, contaPrivada) {
        if (rotuloAtual === 'Seguindo') return { rotulo: 'Seguir', deltaSeguidores: -1, seguindo: false };
        if (rotuloAtual === 'Solicitado') return { rotulo: 'Seguir', deltaSeguidores: 0, seguindo: false };
        return contaPrivada
            ? { rotulo: 'Solicitado', deltaSeguidores: 0, seguindo: false }
            : { rotulo: 'Seguindo', deltaSeguidores: 1, seguindo: true };
    }

    return { idTemporario, formatarEta, criarMedidorEta, reconciliarOtimista, estadoSeguirOtimista };
});
