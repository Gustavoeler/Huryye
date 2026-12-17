import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';

export interface DemoSceneMeta {
  id: string;
  index: number;
  title: string;
  shortLabel: string;
  durationSec: number;
  caption: string;
  steps: [string, string, string];
  proTip: string;
  voiceScript: string;
}

export const DEMO_SCENES: DemoSceneMeta[] = [
  {
    id: 'LOBBY_CREST',
    index: 0,
    title: '1. Salas, Modos e Identidade',
    shortLabel: 'Salas & Clube',
    durationSec: 13,
    caption:
      'Escolha jogar contra Bots ou amigos por código, defina liga e campo e monte escudo e uniformes.',
    steps: [
      'Escolha Brasileirão ou Copa dos Campeões, no Campo 11x11 (2x45 min) ou Futsal 5x5 (sem impedimento).',
      'Crie seu nome, sigla de 3 letras, escudo personalizado e Camisa 1 e 2 para evitar cores parecidas.',
      'Relógio da sala: a 1ª rodada abre em 3 minutos e os próximos jogos rodam de 1:30 em 1:30.',
    ],
    proTip: 'Ao criar uma sala com amigos você escolhe o caixa inicial de R$ 180M até R$ 1.500M.',
    voiceScript:
      'E aí, treinador! Aqui no lobby você escolhe jogar contra bots ou chamar amigos com o código da sala. Dá pra escolher Brasileirão ou Copa dos Campeões, no campo onze contra onze ou no futsal sem impedimento. Depois você monta o nome, a sigla, o escudo e as duas camisas. O primeiro jogo abre em três minutos e os próximos de um minuto e meio em um minuto e meio.',
  },
  {
    id: 'AUCTION',
    index: 1,
    title: '2. Leilão Rápido 3x e Nota 76',
    shortLabel: 'Leilão 3x',
    durationSec: 12,
    caption:
      'Monte seu time titular no leilão em ritmo 3x dando lances ou fechando na hora com Arrematar Já.',
    steps: [
      'Dê lances ou clique em Arrematar Já para garantir o craque antes dos outros técnicos.',
      'Acompanhe seu dinheiro em caixa e quantas vagas faltam preencher em cada setor.',
      'Fechou 11 titulares no campo (ou 5 no futsal), você sai automático; vagas abertas vêm grátis com nota 76.',
    ],
    proTip: 'Não gaste todo o caixa no leilão: deixe reserva para ajustar posições no Mercado Aberto.',
    voiceScript:
      'No leilão o ritmo corre em três vezes. Você dá lance normal ou clica em Arrematar Já pra levar o jogador na hora, sempre de olho no saldo e nas vagas por posição. Fechou onze titulares no campo ou cinco no futsal, você entra direto no campeonato, e as vagas que sobrarem no banco vêm de graça com nota setenta e seis.',
  },
  {
    id: 'SQUAD_TRAIN',
    index: 2,
    title: '3. Escalação, Treino e Venda',
    shortLabel: 'Elenco & Treino',
    durationSec: 12,
    caption:
      'Troque atletas de lugar em 1 clique, evolua em 5 rodadas de treino e faça caixa vendendo cartas.',
    steps: [
      'Em Meu Time, clique em um titular ou reserva e depois em outro atleta para trocar na hora.',
      'Coloque um jogador para treinar: após completar 5 rodadas jogadas, ele sobe +1 ponto.',
      'Precisa de grana? Use Venda Rápida (50% na hora) ou anuncie no mercado pelo preço que quiser.',
    ],
    proTip: 'Faça rodízio com suplentes descansados entre as rodadas para não cansar seus craques.',
    voiceScript:
      'Na aba Meu Time você controla todo o elenco. Pra trocar qualquer jogador, é só clicar em um e depois no outro. Quer evoluir um atleta? Bota ele no treino por cinco rodadas pra ganhar um ponto de nota. E se precisar de caixa, vende na hora por cinquenta por cento ou anuncia no mercado pelo preço que quiser.',
  },
  {
    id: 'INSTRUCTIONS_CRAQUE',
    index: 3,
    title: '4. Instruções Individuais & Craques',
    shortLabel: 'Instruções & Craques',
    durationSec: 15,
    caption:
      'Dê ordens individuais para cada jogador ou ative o Modo Craque com o estilo real dos astros.',
    steps: [
      'Antes ou durante o jogo, defina ordens como Ficar no Ataque, Chutar Mais ou Quebrar na Marcação.',
      'Modo Craque: estrelas famosas têm estilo próprio — Haaland espera na área de cabeça; Mbappé infiltra em velocidade.',
      'Com 1 clique em Sugerir Ideais + Craques, você aplica o melhor papel para cada atleta do time.',
    ],
    proTip: 'Zagueiros duros com "Quebrar na Marcação" roubam mais bolas, mas exigem cuidado com faltas perto da área.',
    voiceScript:
      'Olha essa novidade animal! Na aba Instruções, antes ou durante o jogo, você dá ordens pra cada jogador separado: centroavante ficar lá na frente, meia chutar mais de fora ou zagueiro quebrar firme na marcação. E tem o Modo Craque pros famosos: Haaland espera na área pra cabecear, Mbappé infiltra em velocidade, e com um clique em Sugerir Ideais você ativa tudo no time inteiro.',
  },
  {
    id: 'SPY_TACTICS',
    index: 4,
    title: '5. Espião Tático e Contra-Tática',
    shortLabel: 'Espião Tático',
    durationSec: 11,
    caption:
      'Descubra como o adversário jogou nas últimas rodadas e aplique a contra-tática em 1 clique.',
    steps: [
      'O Espião mostra a formação e o estilo que o rival usou no último jogo ou na maioria.',
      'Clique em Aplicar Contra-Tática para virar a vantagem do duelo e marcar o craque dele.',
      'Fique ligado: o espião lê o histórico passado — o outro técnico ainda pode mexer antes do apito.',
    ],
    proTip: 'Dê uma última checada na formação um pouco antes do relógio zerar para surpreender.',
    voiceScript:
      'Antes da partida, dá uma olhada no Espião Tático. Ele mostra qual formação e estilo o adversário usou nos últimos jogos. Com um clique você aplica a contra-tática certa e marca o craque dele. Só fica esperto porque o rival ainda pode mudar o time antes da bola rolar.',
  },
  {
    id: 'MATCH_LIVE',
    index: 5,
    title: '6. Jogo Ao Vivo, Torcida e Banco',
    shortLabel: 'Jogo & Ordens',
    durationSec: 14,
    caption:
      'Comande no campo 2.5D ou Modo Arena tela cheia, curta a torcida e envie Ordens do Banco sem pressa.',
    steps: [
      'Entre em Modo Arena tela cheia com torcida vibrando, cantos, Ola na arquibancada e goleiros pegando muito.',
      'Sem botão corrido que some! Quando surgir Ajuste do Banco, escolha com calma sua ordem estratégica.',
      'Chutes de longe e jogadores com finalização menor erram mais, deixando cada gol muito mais realista.',
    ],
    proTip: 'Clique em qualquer jogador em campo ao vivo para ver fôlego, nota e mudar a instrução dele na hora.',
    voiceScript:
      'Na hora do jogo você entra no Modo Arena em tela cheia, com torcida gritando, fazendo a Ola e goleiros pegando muito. A gente tirou aqueles botões corridos e colocou as Ordens do Banco, que ficam na tela com calma pra você pressionar, cruzar na área ou fechar a casinha e ganhar bônus no caixa. E dá pra clicar direto no jogador em campo pra ajustar a instrução dele ao vivo.',
  },
  {
    id: 'HALFTIME_PENS',
    index: 6,
    title: '7. Intervalo Secreto e Pênaltis 3D',
    shortLabel: 'Intervalo & Pênaltis',
    durationSec: 13,
    caption:
      'No intervalo mude tudo em segredo e, no mata-mata empatado, decida na disputa de Pênaltis 3D.',
    steps: [
      'Aos 45’ do campo (ou 20’ do futsal), o jogo pausa para até 3 trocas e ajustes táticos secretos.',
      'O técnico adversário só descobre suas mudanças quando o 2º tempo recomeçar.',
      'Empatou no mata-mata? Você mira o canto, mede a força e escolhe o lado para o goleiro pular em 3D.',
    ],
    proTip: 'Guarde pelo menos uma substituição para colocar um ponta veloz descansado no intervalo.',
    voiceScript:
      'No intervalo o jogo pausa pra você respirar e pensar. Dá pra fazer até três trocas e mudar toda a tática em segredo — o rival só descobre quando começa o segundo tempo. E se empatar no mata-mata, vai pros Pênaltis em três D, onde você escolhe o canto e a força do chute e decide pra onde seu goleiro vai pular.',
  },
  {
    id: 'MARKET_LIBERTADORA',
    index: 7,
    title: '8. Mercado, 12 Rodadas e Libertadora',
    shortLabel: 'Mercado & G-4',
    durationSec: 13,
    caption:
      'Reforce o time no Mercado Aberto, busque o G-4 em 12 rodadas e brigue pela Copa Libertadora.',
    steps: [
      'Contrate craques livres (preço equilibrado pelo caixa da sala) ou cartas de rivais; compras avisam no rodapé.',
      'A liga dura 12 rodadas: ficar no G-4 garante prêmio em dinheiro na conta.',
      'Ao entrar no G-4, clique em "Você passou para a Copa Libertadora!" para jogar grupos, mata-mata e a Final.',
    ],
    proTip: 'Compare jogadores anunciados por rivais com os livres do sistema para achar ótimas pechinchas.',
    voiceScript:
      'Entre as rodadas, o Mercado Aberto traz reforços com preço equilibrado pro caixa da sala ou cartas anunciadas por rivais, tudo com aviso no rodapé. Após doze rodadas, quem fecha no G quatro ganha prêmio em dinheiro e o convite pra Copa Libertadora, com grupos e mata-mata de um minuto e meio até a Grande Final!',
  },
];

const TOTAL_DURATION_SEC = DEMO_SCENES.reduce((acc, s) => acc + s.durationSec, 0);

// Persistent browser session cache so once all 8 scenes load, re-opening is instant
const GLOBAL_TTS_CACHE = new Map<string, string>();
const GLOBAL_TTS_INFLIGHT = new Map<string, Promise<string | null>>();

function getSceneCacheKey(scene: DemoSceneMeta): string {
  return `lite-br-v7:${scene.id}:${scene.voiceScript}`;
}

let bgPrewarmStarted = false;

async function fetchSceneAudioUrl(idx: number): Promise<string | null> {
  const scene = DEMO_SCENES[idx];
  if (!scene) return null;
  const key = getSceneCacheKey(scene);

  const cached = GLOBAL_TTS_CACHE.get(key);
  if (cached) return cached;

  const existingPromise = GLOBAL_TTS_INFLIGHT.get(key);
  if (existingPromise) return existingPromise;

  const task = (async () => {
    try {
      const res = await fetch('/api/tutorial-tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sceneId: scene.id, text: scene.voiceScript }),
      });
      if (!res.ok) {
        throw new Error('Falha ao carregar áudio');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      GLOBAL_TTS_CACHE.set(key, url);
      return url;
    } catch {
      return null;
    } finally {
      GLOBAL_TTS_INFLIGHT.delete(key);
    }
  })();

  GLOBAL_TTS_INFLIGHT.set(key, task);
  return task;
}

interface DemoVideoModalProps {
  open: boolean;
  initialScene?: number;
  onClose: () => void;
}

function formatClock(sec: number): string {
  const clamped = Math.max(0, Math.min(TOTAL_DURATION_SEC, Math.floor(sec)));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getSceneAtTime(timeSec: number): { sceneIdx: number; localT: number } {
  let acc = 0;
  for (let i = 0; i < DEMO_SCENES.length; i++) {
    const dur = DEMO_SCENES[i].durationSec;
    if (timeSec < acc + dur || i === DEMO_SCENES.length - 1) {
      return {
        sceneIdx: i,
        localT: Math.max(0, Math.min(1, (timeSec - acc) / dur)),
      };
    }
    acc += dur;
  }
  return { sceneIdx: 0, localT: 0 };
}

function getSceneStartSec(idx: number): number {
  let acc = 0;
  for (let i = 0; i < idx && i < DEMO_SCENES.length; i++) {
    acc += DEMO_SCENES[i].durationSec;
  }
  return acc;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export const DemoVideoModal: React.FC<DemoVideoModalProps> = ({
  open,
  initialScene = 0,
  onClose,
}) => {
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<1 | 1.5>(1);
  const [soundOn, setSoundOn] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [preloadDone, setPreloadDone] = useState(false);
  const [loadedScenesCount, setLoadedScenesCount] = useState(0);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [currentTimeSec, setCurrentTimeSec] = useState(() => getSceneStartSec(initialScene));

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const timeRef = useRef(currentTimeSec);
  const prevSceneRef = useRef(initialScene);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeVoiceSceneRef = useRef<number>(-1);
  const audioPlayingRef = useRef(false);
  const playbackTokenRef = useRef(0);
  const openRef = useRef(open);
  openRef.current = open;
  const playingRef = useRef(playing);
  playingRef.current = playing;
  const soundOnRef = useRef(soundOn);
  soundOnRef.current = soundOn;
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const preloadDoneRef = useRef(preloadDone);
  preloadDoneRef.current = preloadDone;

  const stopVoice = () => {
    playbackTokenRef.current += 1;
    audioPlayingRef.current = false;
    setIsSpeaking(false);
    const el = audioRef.current;
    if (el) {
      el.pause();
      el.currentTime = 0;
    }
  };

  const playSceneVoice = async (idx: number, rateSpeed: 1 | 1.5, resumeOnly = false) => {
    const el = audioRef.current;
    if (!el) return;

    if (resumeOnly && activeVoiceSceneRef.current === idx && el.src) {
      try {
        el.playbackRate = rateSpeed;
        await el.play();
        audioPlayingRef.current = true;
        setIsSpeaking(true);
        return;
      } catch {
        // Fall through to full load
      }
    }

    const token = ++playbackTokenRef.current;
    activeVoiceSceneRef.current = idx;
    audioPlayingRef.current = false;
    setIsSpeaking(false);
    setAudioError(null);
    el.pause();

    const url = await fetchSceneAudioUrl(idx);
    if (token !== playbackTokenRef.current) return;

    if (!openRef.current || !playingRef.current || !soundOnRef.current) return;
    if (!url) {
      setAudioError('Narração indisponível no momento');
      return;
    }

    try {
      el.src = url;
      el.playbackRate = rateSpeed;
      el.currentTime = 0;
      await el.play();
      if (token === playbackTokenRef.current) {
        audioPlayingRef.current = true;
        setIsSpeaking(true);
      }
    } catch {
      audioPlayingRef.current = false;
      setIsSpeaking(false);
    }
  };

  // Initialize single Audio element
  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'auto';
    audio.onended = () => {
      audioPlayingRef.current = false;
      setIsSpeaking(false);
    };
    audio.onerror = () => {
      audioPlayingRef.current = false;
      setIsSpeaking(false);
    };
    audioRef.current = audio;

    return () => {
      audio.pause();
      audio.src = '';
      audioRef.current = null;
    };
  }, []);

  // Silent background pre-warm once after mount so opening the tutorial feels instant
  useEffect(() => {
    if (bgPrewarmStarted) return;
    bgPrewarmStarted = true;
    const timer = window.setTimeout(() => {
      const queue = DEMO_SCENES.map((s) => s.index);
      const worker = async () => {
        while (queue.length > 0) {
          const nextIdx = queue.shift();
          if (nextIdx === undefined) break;
          await fetchSceneAudioUrl(nextIdx);
        }
      };
      void Promise.all([worker(), worker()]);
    }, 600);
    return () => window.clearTimeout(timer);
  }, []);

  // Start playback IMMEDIATELY as soon as the initial scene is ready while prefetching others in parallel
  useEffect(() => {
    if (!open) {
      activeVoiceSceneRef.current = -1;
      stopVoice();
      setPlaying(false);
      return;
    }

    let cancelled = false;
    const safeInitial = Math.max(0, Math.min(DEMO_SCENES.length - 1, initialScene));
    const startSec = getSceneStartSec(safeInitial);
    timeRef.current = startSec;
    prevSceneRef.current = safeInitial;
    activeVoiceSceneRef.current = -1;
    setCurrentTimeSec(startSec);
    setAudioError(null);

    const initialSceneObj = DEMO_SCENES[safeInitial];
    const initialCached = initialSceneObj
      ? GLOBAL_TTS_CACHE.has(getSceneCacheKey(initialSceneObj))
      : false;
    const alreadyCachedCount = DEMO_SCENES.filter((s) =>
      GLOBAL_TTS_CACHE.has(getSceneCacheKey(s))
    ).length;

    setLoadedScenesCount(alreadyCachedCount);

    if (initialCached) {
      setPreloadDone(true);
      setPlaying(true);
    } else {
      setPlaying(false);
      setPreloadDone(false);
    }

    const startAndPrefetch = async () => {
      let doneCount = alreadyCachedCount;
      const markOneDone = () => {
        if (cancelled) return;
        doneCount = Math.min(
          DEMO_SCENES.length,
          DEMO_SCENES.filter((s) => GLOBAL_TTS_CACHE.has(getSceneCacheKey(s))).length || doneCount + 1
        );
        setLoadedScenesCount(doneCount);
      };

      // 1) Fetch initial scene immediately so user starts watching right away (~0.5-1.2s)
      const firstPromise = initialCached
        ? Promise.resolve(GLOBAL_TTS_CACHE.get(getSceneCacheKey(initialSceneObj)) || null)
        : fetchSceneAudioUrl(safeInitial).then((url) => {
            markOneDone();
            if (!cancelled) {
              setPreloadDone(true);
              setPlaying(true);
            }
            return url;
          });

      // 2) Simultaneously prefetch remaining scenes in parallel in background (4 workers)
      const remaining = DEMO_SCENES.map((s) => s.index).filter(
        (idx) => idx !== safeInitial && !GLOBAL_TTS_CACHE.has(getSceneCacheKey(DEMO_SCENES[idx]))
      );

      const bgWorker = async () => {
        while (remaining.length > 0 && !cancelled) {
          const nextIdx = remaining.shift();
          if (nextIdx === undefined) break;
          await fetchSceneAudioUrl(nextIdx);
          markOneDone();
        }
      };

      await Promise.all([firstPromise, bgWorker(), bgWorker(), bgWorker(), bgWorker()]);

      if (!cancelled) {
        setLoadedScenesCount(DEMO_SCENES.length);
        setPreloadDone(true);
      }
    };

    void startAndPrefetch();

    return () => {
      cancelled = true;
    };
  }, [open, initialScene]);

  const currentSceneIdxForVoice = getSceneAtTime(currentTimeSec).sceneIdx;

  // Trigger preloaded voice cleanly whenever scene changes or play/mute changes
  useEffect(() => {
    if (!open || !preloadDone) return;
    if (!soundOn) {
      stopVoice();
      activeVoiceSceneRef.current = -1;
      return;
    }
    if (!playing) {
      audioPlayingRef.current = false;
      setIsSpeaking(false);
      audioRef.current?.pause();
      return;
    }
    if (activeVoiceSceneRef.current !== currentSceneIdxForVoice) {
      void playSceneVoice(currentSceneIdxForVoice, speed, false);
    } else if (audioRef.current && audioRef.current.paused && audioRef.current.src && !audioRef.current.ended) {
      void playSceneVoice(currentSceneIdxForVoice, speed, true);
    }
  }, [open, preloadDone, playing, soundOn, currentSceneIdxForVoice]);

  // Adjust playbackRate dynamically without restarting current sentence
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }, [speed]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        stopVoice();
        onClose();
      } else if (e.key === ' ') {
        e.preventDefault();
        if (!preloadDoneRef.current) return;
        setPlaying((p) => !p);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (!preloadDoneRef.current) return;
        const { sceneIdx } = getSceneAtTime(timeRef.current);
        const nextIdx = Math.min(DEMO_SCENES.length - 1, sceneIdx + 1);
        const nextSec = getSceneStartSec(nextIdx);
        timeRef.current = nextSec;
        activeVoiceSceneRef.current = -1;
        setCurrentTimeSec(nextSec);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (!preloadDoneRef.current) return;
        const { sceneIdx } = getSceneAtTime(timeRef.current);
        const prevIdx = Math.max(0, sceneIdx - 1);
        const prevSec = getSceneStartSec(prevIdx);
        timeRef.current = prevSec;
        activeVoiceSceneRef.current = -1;
        setCurrentTimeSec(prevSec);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    let rafId = 0;
    let lastTs = performance.now();

    const drawFrame = (ts: number) => {
      const dt = Math.min(0.08, (ts - lastTs) / 1000);
      lastTs = ts;

      if (playing) {
        const curInfo = getSceneAtTime(timeRef.current);
        const curSceneDur = DEMO_SCENES[curInfo.sceneIdx]?.durationSec ?? 13;
        const curSceneEnd = getSceneStartSec(curInfo.sceneIdx) + curSceneDur;
        let next = timeRef.current + dt * speed;
        const stillNarrating =
          soundOn && audioPlayingRef.current && audioRef.current && !audioRef.current.ended;

        if (stillNarrating && next >= curSceneEnd - 0.05) {
          next = curSceneEnd - 0.05;
        } else if (next >= TOTAL_DURATION_SEC) {
          next = 0;
        }
        timeRef.current = next;
        setCurrentTimeSec(next);
      }

      const { sceneIdx, localT } = getSceneAtTime(timeRef.current);
      if (sceneIdx !== prevSceneRef.current) {
        prevSceneRef.current = sceneIdx;
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const W = 640;
        const H = 360;
        if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
          canvas.width = W * dpr;
          canvas.height = H * dpr;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);
          renderDemoScene(ctx, W, H, sceneIdx, localT, ts / 1000);
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(drawFrame);
    };

    rafId = requestAnimationFrame(drawFrame);
    return () => cancelAnimationFrame(rafId);
  }, [open, playing, speed, soundOn]);

  if (!open) return null;

  const { sceneIdx, localT } = getSceneAtTime(currentTimeSec);
  const currentScene = DEMO_SCENES[sceneIdx] || DEMO_SCENES[0];
  const activeSubStep = localT < 0.34 ? 0 : localT < 0.68 ? 1 : 2;
  const progressPct = (currentTimeSec / TOTAL_DURATION_SEC) * 100;

  const jumpToScene = (idx: number) => {
    if (!preloadDoneRef.current) return;
    const safeIdx = Math.max(0, Math.min(DEMO_SCENES.length - 1, idx));
    const sec = getSceneStartSec(safeIdx);
    timeRef.current = sec;
    prevSceneRef.current = safeIdx;
    activeVoiceSceneRef.current = -1;
    setCurrentTimeSec(sec);
    setPlaying(true);
    if (soundOn) {
      void playSceneVoice(safeIdx, speedRef.current, false);
    }
  };

  const handleScrub = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!preloadDoneRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetSec = ratio * TOTAL_DURATION_SEC;
    timeRef.current = targetSec;
    activeVoiceSceneRef.current = -1;
    setCurrentTimeSec(targetSec);
  };

  const handleTogglePlay = () => {
    if (!preloadDoneRef.current) return;
    setPlaying((p) => {
      const next = !p;
      if (next && soundOn) {
        void playSceneVoice(sceneIdx, speedRef.current, true);
      }
      return next;
    });
  };

  const handleToggleVoice = () => {
    setSoundOn((prev) => {
      const next = !prev;
      if (next && playing) {
        activeVoiceSceneRef.current = -1;
        void playSceneVoice(sceneIdx, speedRef.current, false);
      } else if (!next) {
        stopVoice();
      }
      return next;
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Vídeo tutorial completo de como jogar"
      onClick={() => {
        stopVoice();
        onClose();
      }}
    >
      <div
        className="w-full max-w-3xl bg-white rounded-3xl border border-emerald-200 shadow-2xl overflow-hidden flex flex-col max-h-[94vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Clean White & Emerald Header */}
        <div className="px-4 sm:px-6 py-3 bg-white border-b border-slate-100 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              Tutorial Narrado · Cena {sceneIdx + 1} de {DEMO_SCENES.length} · {currentScene.title}
            </p>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 truncate">
              Como Jogar Passo a Passo ({formatClock(TOTAL_DURATION_SEC)})
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleVoice}
              className={`h-9 px-3 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                soundOn
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Mic className="w-3.5 h-3.5" />
              <span>
                {!soundOn
                  ? 'Ativar Voz'
                  : !preloadDone
                    ? 'Abrindo Voz...'
                    : isSpeaking
                      ? 'Narrando'
                      : audioError
                        ? 'Tentar Voz'
                        : loadedScenesCount < DEMO_SCENES.length
                          ? `Voz (${loadedScenesCount}/${DEMO_SCENES.length})`
                          : 'Voz Pronta'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                stopVoice();
                onClose();
              }}
              aria-label="Fechar vídeo tutorial"
              className="w-9 h-9 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 flex items-center justify-center shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body so Video + Explanation + Chapter Grid never clip */}
        <div className="overflow-y-auto flex-1">
          {/* 16:9 Animated Video Stage */}
          <div className="relative bg-[#071811] aspect-video w-full overflow-hidden select-none">
            <canvas
              ref={canvasRef}
              onClick={() => {
                if (preloadDone) handleTogglePlay();
              }}
              className="w-full h-full block cursor-pointer"
            />

            {!preloadDone && (
              <div className="absolute inset-0 z-20 bg-slate-950/80 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center text-white">
                <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center mb-2.5 animate-pulse">
                  <Mic className="w-5 h-5 text-emerald-300" />
                </div>
                <p className="text-sm sm:text-base font-extrabold">
                  Iniciando narração da Cena {initialScene + 1}...
                </p>
                <p className="text-xs text-emerald-200 mt-1">
                  As próximas cenas carregam em segundo plano enquanto você assiste.
                </p>
              </div>
            )}

            {/* Player Controls Overlay Bar */}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/95 via-slate-950/75 to-transparent px-3 sm:px-4 pt-6 pb-2.5 space-y-2">
              {/* Scrubber */}
              <div
                role="slider"
                aria-label="Progresso do vídeo"
                aria-valuemin={0}
                aria-valuemax={TOTAL_DURATION_SEC}
                aria-valuenow={Math.round(currentTimeSec)}
                onClick={handleScrub}
                className="relative h-2 rounded-full bg-white/20 cursor-pointer group"
              >
                <div
                  className="h-full rounded-full bg-emerald-400 transition-[width] duration-75"
                  style={{ width: `${progressPct}%` }}
                />
                {/* Scene Markers */}
                {DEMO_SCENES.slice(1).map((sc) => {
                  const leftPct = (getSceneStartSec(sc.index) / TOTAL_DURATION_SEC) * 100;
                  return (
                    <span
                      key={sc.id}
                      style={{ left: `${leftPct}%` }}
                      className="absolute top-0 bottom-0 w-0.5 bg-slate-950/70"
                    />
                  );
                })}
              </div>

              {/* Bottom Controls */}
              <div className="flex items-center justify-between gap-2 text-white">
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    onClick={handleTogglePlay}
                    aria-label={playing ? 'Pausar vídeo' : 'Reproduzir vídeo'}
                    className="w-8 h-8 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 flex items-center justify-center transition-colors"
                  >
                    {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => jumpToScene(sceneIdx - 1)}
                    disabled={sceneIdx === 0}
                    aria-label="Cena anterior"
                    className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 flex items-center justify-center"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => jumpToScene(sceneIdx + 1)}
                    disabled={sceneIdx === DEMO_SCENES.length - 1}
                    aria-label="Próxima cena"
                    className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 flex items-center justify-center"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => jumpToScene(0)}
                    aria-label="Reiniciar vídeo"
                    className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <span className="ml-1 text-[11px] font-mono text-emerald-200 tabular-nums">
                    {formatClock(currentTimeSec)} / {formatClock(TOTAL_DURATION_SEC)}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSpeed((s) => (s === 1 ? 1.5 : 1))}
                    className="px-2.5 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-mono font-bold tabular-nums"
                  >
                    {speed}x
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleVoice}
                    aria-label={soundOn ? 'Silenciar narração' : 'Ativar narração'}
                    className={`px-2.5 h-8 rounded-lg inline-flex items-center gap-1.5 text-[11px] font-bold transition-colors ${
                      soundOn
                        ? 'bg-emerald-500/25 hover:bg-emerald-500/35 text-emerald-200 border border-emerald-400/40'
                        : 'bg-white/10 hover:bg-white/20 text-white'
                    }`}
                  >
                    {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                    <span className="hidden sm:inline">{soundOn ? 'Ouvir Voz' : 'Mudo'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Step-by-Step Detailed Explanation Panel synced with active scene */}
          <div className="px-4 sm:px-6 py-3.5 bg-emerald-50/75 border-t border-emerald-100 space-y-2.5">
            <p className="text-xs sm:text-sm font-extrabold text-emerald-950 leading-snug">
              {currentScene.caption}
            </p>

            <div className="grid grid-cols-1 gap-1.5">
              {currentScene.steps.map((stepText, idx) => {
                const isActiveStep = idx === activeSubStep;
                const isDoneStep = idx < activeSubStep;
                return (
                  <div
                    key={idx}
                    className={`flex items-start gap-2 rounded-xl px-2.5 py-1.5 border transition-colors ${
                      isActiveStep
                        ? 'bg-white border-emerald-300 shadow-2xs'
                        : isDoneStep
                          ? 'bg-emerald-100/60 border-emerald-200/70'
                          : 'bg-white/60 border-transparent'
                    }`}
                  >
                    <span
                      className={`mt-0.5 w-5 h-5 rounded-md text-[10px] font-mono font-extrabold flex items-center justify-center shrink-0 ${
                        isActiveStep
                          ? 'bg-emerald-600 text-white'
                          : isDoneStep
                            ? 'bg-emerald-200 text-emerald-900'
                            : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {isDoneStep ? <CheckCircle2 className="w-3.5 h-3.5" /> : idx + 1}
                    </span>
                    <p
                      className={`text-xs leading-snug ${
                        isActiveStep ? 'font-bold text-slate-900' : 'font-medium text-slate-700'
                      }`}
                    >
                      {stepText}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200/80 px-3 py-2 text-amber-950">
              <Lightbulb className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <p className="text-[11px] sm:text-xs font-semibold leading-snug">
                <span className="font-extrabold">Dica prática: </span>
                {currentScene.proTip}
              </p>
            </div>
          </div>

          {/* 8-Chapter Switcher Grid */}
          <div className="p-3 sm:p-4 bg-slate-50 border-t border-slate-100">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {DEMO_SCENES.map((sc) => {
                const active = sc.index === sceneIdx;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => jumpToScene(sc.index)}
                    className={`min-h-[44px] px-2.5 py-2 rounded-xl border text-left transition-colors ${
                      active
                        ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-emerald-300'
                    }`}
                  >
                    <p
                      className={`text-[10px] font-mono font-bold ${
                        active ? 'text-emerald-100' : 'text-emerald-700'
                      }`}
                    >
                      Cena {sc.index + 1} · {sc.durationSec}s
                    </p>
                    <p className="text-xs font-extrabold truncate">{sc.shortLabel}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================
// Animated Canvas Scene Renderer (Crisp Step-by-Step Motion)
// ============================================================

function renderDemoScene(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  sceneIdx: number,
  t: number,
  clockSec: number
) {
  // Background gradient (deep clean emerald studio)
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#051F16');
  bg.addColorStop(1, '#092B1E');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle decorative grid
  ctx.strokeStyle = 'rgba(255,255,255,0.04)';
  ctx.lineWidth = 1;
  for (let x = 0; x < W; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  for (let y = 0; y < H; y += 40) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  const activeStep = t < 0.34 ? 1 : t < 0.68 ? 2 : 3;

  // Top chapter header pill inside video frame
  ctx.fillStyle = 'rgba(16, 185, 129, 0.2)';
  roundRectPath(ctx, 24, 16, 290, 26, 8);
  ctx.fill();
  ctx.fillStyle = '#6EE7B7';
  ctx.font = '800 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(DEMO_SCENES[sceneIdx].title.toUpperCase(), 34, 33);

  // Right step badge
  ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
  roundRectPath(ctx, W - 144, 16, 120, 26, 8);
  ctx.fill();
  ctx.fillStyle = '#FDE68A';
  ctx.font = '800 11px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`PASSO ${activeStep} DE 3`, W - 84, 33);
  ctx.textAlign = 'left';

  if (sceneIdx === 0) {
    drawSceneLobbyAndCrest(ctx, t, clockSec);
  } else if (sceneIdx === 1) {
    drawSceneAuction(ctx, t);
  } else if (sceneIdx === 2) {
    drawSceneSquadAndTrain(ctx, t);
  } else if (sceneIdx === 3) {
    drawSceneInstructionsCraque(ctx, t, clockSec);
  } else if (sceneIdx === 4) {
    drawSceneTactics(ctx, t);
  } else if (sceneIdx === 5) {
    drawSceneMatchLive(ctx, t, clockSec);
  } else if (sceneIdx === 6) {
    drawSceneHalftimePenalties(ctx, t, clockSec);
  } else {
    drawSceneMarketAndLibertadora(ctx, t);
  }
}

function drawSceneLobbyAndCrest(ctx: CanvasRenderingContext2D, t: number, clockSec: number) {
  if (t < 0.52) {
    drawSceneLobbyModes(ctx, t * 1.9, clockSec);
  } else {
    drawSceneCrestKits(ctx, (t - 0.52) / 0.48);
  }
}

function drawSceneLobbyModes(ctx: CanvasRenderingContext2D, t: number, clockSec: number) {
  const step = t < 0.34 ? 1 : t < 0.68 ? 2 : 3;
  const offsetY = (1 - Math.min(1, t * 4)) * 12;

  // Card 1: Liga / Elencos exclusivos (Brasileirão vs Copa dos Campeões)
  ctx.fillStyle = '#FFFFFF';
  roundRectPath(ctx, 28, 54 + offsetY, 284, 178, 16);
  ctx.fill();
  if (step === 1) {
    ctx.strokeStyle = '#10B981';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  ctx.fillStyle = '#0F172A';
  ctx.font = '800 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('1 · Elenco Exclusivo da Sala', 42, 78 + offsetY);

  // Brasileirão box
  ctx.fillStyle = '#ECFDF5';
  roundRectPath(ctx, 42, 90 + offsetY, 256, 56, 10);
  ctx.fill();
  ctx.strokeStyle = '#10B981';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#065F46';
  ctx.font = '800 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('🇧🇷 Modo Brasileirão', 54, 113 + offsetY);
  ctx.fillStyle = '#047857';
  ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Só jogadores que atuam no Brasileirão', 54, 132 + offsetY);

  // Copa dos Campeões box
  ctx.fillStyle = '#EFF6FF';
  roundRectPath(ctx, 42, 156 + offsetY, 256, 56, 10);
  ctx.fill();
  ctx.strokeStyle = '#3B82F6';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#1E3A8A';
  ctx.font = '800 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('⭐ Copa dos Campeões', 54, 179 + offsetY);
  ctx.fillStyle = '#1D4ED8';
  ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Só astros da Liga Europeia (PSG, Real...)', 54, 198 + offsetY);

  // Card 2: Modalidades 11v11 vs Futsal 5x5
  ctx.fillStyle = '#FFFFFF';
  roundRectPath(ctx, 328, 54 + offsetY, 284, 178, 16);
  ctx.fill();
  if (step === 2) {
    ctx.strokeStyle = '#10B981';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  ctx.fillStyle = '#0F172A';
  ctx.font = '800 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('2 · Campo ou Quadra + Amigos', 342, 78 + offsetY);

  // Mini 11v11 pitch
  ctx.fillStyle = '#059669';
  roundRectPath(ctx, 342, 92 + offsetY, 122, 74, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(350, 99 + offsetY, 106, 60);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('11v11 Campo', 356, 128 + offsetY);
  ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('2x45 min', 356, 144 + offsetY);

  // Mini 5x5 futsal court
  ctx.fillStyle = '#0284C7';
  roundRectPath(ctx, 476, 92 + offsetY, 122, 74, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.strokeRect(484, 99 + offsetY, 106, 60);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Futsal 5x5', 492, 128 + offsetY);
  ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Sem impedimento', 492, 144 + offsetY);

  // Bots vs Código bar
  ctx.fillStyle = '#F8FAFC';
  roundRectPath(ctx, 342, 178 + offsetY, 256, 38, 10);
  ctx.fill();
  ctx.strokeStyle = '#CBD5E1';
  ctx.stroke();
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 11px "JetBrains Mono", monospace';
  ctx.fillText('🤖 BOTS  ou  🔑 CÓDIGO: LIGA7F', 355, 201 + offsetY);

  // Bottom bar: Schedule 3:00 -> 1:30
  const pulse = step === 3 ? 0.32 + 0.14 * Math.sin(clockSec * 5) : 0.18;
  ctx.fillStyle = `rgba(16, 185, 129, ${pulse})`;
  roundRectPath(ctx, 28, 246, 584, 42, 12);
  ctx.fill();
  ctx.strokeStyle = step === 3 ? '#34D399' : 'rgba(110, 231, 183, 0.35)';
  ctx.lineWidth = step === 3 ? 2 : 1;
  ctx.stroke();

  ctx.fillStyle = '#FDE68A';
  ctx.font = '800 12px "JetBrains Mono", monospace';
  ctx.fillText('⏱ 3 · RELÓGIO:', 44, 271);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('1ª partida inicia em 3:00 min  →  próximas de 1:30 em 1:30', 152, 271);
}

function drawSceneCrestKits(ctx: CanvasRenderingContext2D, t: number) {
  const step = Math.floor(t * 3) % 3;
  const palettes = [
    ['#059669', '#FFFFFF', 'AUR', 'Aurora FC'],
    ['#0F172A', '#34D399', 'BRZ', 'Brasil Sul'],
    ['#047857', '#FBBF24', 'FUT', 'Estrela EC'],
  ];
  const [p1, p2, sigla, name] = palettes[step];

  // Main Card
  ctx.fillStyle = '#FFFFFF';
  roundRectPath(ctx, 42, 54, 556, 232, 20);
  ctx.fill();

  // Top 3-step checklist strip inside card
  drawCrestBadge(ctx, 64, 68, '1. Nome & Sigla', step === 0);
  drawCrestBadge(ctx, 234, 68, '2. Escudo & Cores', step === 1);
  drawCrestBadge(ctx, 412, 68, '3. Camisa 1 e 2', step === 2);

  // Animated Shield
  ctx.save();
  ctx.translate(155, 185);
  const scale = 1 + 0.04 * Math.sin(t * Math.PI * 4);
  ctx.scale(scale, scale);

  ctx.beginPath();
  ctx.moveTo(0, -54);
  ctx.lineTo(44, -38);
  ctx.lineTo(40, 16);
  ctx.quadraticCurveTo(0, 54, 0, 54);
  ctx.quadraticCurveTo(0, 54, -40, 16);
  ctx.lineTo(-44, -38);
  ctx.closePath();
  ctx.fillStyle = p1;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = p2;
  ctx.stroke();

  ctx.fillStyle = p2;
  ctx.font = '800 24px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(sigla, 0, 9);
  ctx.restore();
  ctx.textAlign = 'left';

  ctx.fillStyle = '#0F172A';
  ctx.font = '800 13px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${name} (${sigla})`, 155, 265);
  ctx.textAlign = 'left';

  // Jersey 1 & 2 Previews
  const drawShirt = (x: number, primary: string, secondary: string, label: string, sub: string) => {
    ctx.fillStyle = '#F8FAFC';
    roundRectPath(ctx, x, 110, 146, 152, 14);
    ctx.fill();
    ctx.strokeStyle = step === 2 ? '#10B981' : '#E2E8F0';
    ctx.lineWidth = step === 2 ? 2 : 1.5;
    ctx.stroke();

    // Jersey body
    ctx.fillStyle = primary;
    roundRectPath(ctx, x + 44, 128, 58, 66, 9);
    ctx.fill();
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Band
    ctx.fillStyle = secondary;
    ctx.fillRect(x + 44, 153, 58, 12);

    ctx.fillStyle = '#0F172A';
    ctx.font = '800 12px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, x + 73, 218);
    ctx.fillStyle = '#64748B';
    ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(sub, x + 73, 236);
    ctx.textAlign = 'left';
  };

  drawShirt(252, p1, p2, 'Camisa 1 (Titular)', 'Jogos em casa');
  drawShirt(420, '#FFFFFF', p1, 'Camisa 2 (Reserva)', 'Evita cores iguais');
}

function drawCrestBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string,
  active: boolean
) {
  ctx.fillStyle = active ? '#ECFDF5' : '#F1F5F9';
  roundRectPath(ctx, x, y, 156, 26, 8);
  ctx.fill();
  ctx.strokeStyle = active ? '#10B981' : '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = active ? '#065F46' : '#475569';
  ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, x + 78, y + 17);
  ctx.textAlign = 'left';
}

function drawSceneAuction(ctx: CanvasRenderingContext2D, t: number) {
  // Left Card: Player Auction Card (3x Speed)
  ctx.fillStyle = '#0F172A';
  roundRectPath(ctx, 28, 54, 282, 190, 16);
  ctx.fill();
  ctx.strokeStyle = '#FBBF24';
  ctx.lineWidth = 2;
  ctx.stroke();

  // 3x Speed badge
  ctx.fillStyle = '#F59E0B';
  roundRectPath(ctx, 212, 66, 84, 20, 6);
  ctx.fill();
  ctx.fillStyle = '#0F172A';
  ctx.font = '800 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('⚡ RITMO 3x', 254, 79);
  ctx.textAlign = 'left';

  // Countdown bar
  const remain = Math.max(0.1, 1 - ((t * 2.5) % 1));
  ctx.fillStyle = '#1E293B';
  roundRectPath(ctx, 44, 72, 156, 8, 4);
  ctx.fill();
  ctx.fillStyle = remain < 0.35 ? '#F43F5E' : '#FBBF24';
  roundRectPath(ctx, 44, 72, 156 * remain, 8, 4);
  ctx.fill();

  ctx.fillStyle = '#FBBF24';
  ctx.font = '800 30px "Barlow Condensed", sans-serif';
  ctx.fillText('89 OVR', 44, 118);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 15px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('ATA · Craque do Leilão', 44, 140);

  const bought = t > 0.45;
  ctx.fillStyle = bought ? '#34D399' : '#FBBF24';
  ctx.font = '800 14px "JetBrains Mono", monospace';
  ctx.fillText(bought ? 'Lance final: R$ 48M' : 'Lance atual: R$ 35M', 44, 168);

  // Instant Buyout Button
  ctx.fillStyle = bought ? '#10B981' : '#FBBF24';
  roundRectPath(ctx, 44, 188, 250, 38, 10);
  ctx.fill();
  ctx.fillStyle = '#0F172A';
  ctx.font = '800 12px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(bought ? '✓ Arrematado! (Sai ao fechar 11)' : 'Arrematar Já (R$ 48M)', 169, 211);
  ctx.textAlign = 'left';

  // Right Card: Auto-fill OVR 76 Pitch preview
  ctx.fillStyle = '#FFFFFF';
  roundRectPath(ctx, 326, 54, 286, 190, 16);
  ctx.fill();
  ctx.fillStyle = '#047857';
  roundRectPath(ctx, 340, 68, 258, 126, 12);
  ctx.fill();

  const slots = [
    [469, 174, true],
    [405, 146, false],
    [533, 146, false],
    [469, 114, bought],
    [412, 88, false],
    [526, 88, false],
  ] as const;

  slots.forEach(([sx, sy, filled]) => {
    ctx.beginPath();
    ctx.arc(sx, sy, 13, 0, Math.PI * 2);
    ctx.fillStyle = filled ? '#34D399' : '#064E3B';
    ctx.fill();
    ctx.strokeStyle = filled ? '#FFFFFF' : 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = filled ? '#0F172A' : '#D1FAE5';
    ctx.font = '800 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(filled ? '89' : '76*', sx, sy + 3);
  });
  ctx.textAlign = 'left';

  ctx.fillStyle = '#0F172A';
  ctx.font = '800 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Vagas abertas completam grátis: OVR 76', 346, 216);
  ctx.fillStyle = '#047857';
  ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Meta: 11 no Campo · 5 no Futsal', 346, 233);

  // Bottom auction guide bar (no purchase toast here — purchase alerts only in Mercado Aberto)
  ctx.fillStyle = bought ? 'rgba(16, 185, 129, 0.25)' : 'rgba(255,255,255,0.08)';
  roundRectPath(ctx, 28, 254, 584, 34, 10);
  ctx.fill();
  ctx.strokeStyle = bought ? '#34D399' : 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    bought
      ? '✓ Time completo! Saindo direto para montar a escalação no campeonato'
      : '⚡ Leilão em 3x: acompanhe seu caixa e as vagas abertas por posição',
    44,
    275
  );
}

function drawSceneSquadAndTrain(ctx: CanvasRenderingContext2D, t: number) {
  const step = t < 0.34 ? 1 : t < 0.68 ? 2 : 3;

  // Left card: Reserva <-> Suplente Swap
  ctx.fillStyle = '#FFFFFF';
  roundRectPath(ctx, 28, 54, 284, 234, 16);
  ctx.fill();
  if (step === 1) {
    ctx.strokeStyle = '#10B981';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  ctx.fillStyle = '#0F172A';
  ctx.font = '800 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('1 · Trocar Reserva ↔ Suplente', 42, 78);

  const swapped = t > 0.22;
  // Reserva slot
  ctx.fillStyle = '#ECFDF5';
  roundRectPath(ctx, 42, 92, 256, 56, 12);
  ctx.fill();
  ctx.strokeStyle = '#10B981';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#065F46';
  ctx.font = '800 10px "JetBrains Mono", monospace';
  ctx.fillText('BANCO RESERVA (ENTRA NO JOGO)', 54, 110);
  ctx.fillStyle = '#0F172A';
  ctx.font = '800 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(swapped ? '⚡ Pedro Henrique · OVR 82' : 'Lucas Silva · OVR 77', 54, 132);

  // Swap icon badge
  ctx.fillStyle = '#10B981';
  roundRectPath(ctx, 138, 154, 64, 24, 8);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 11px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('⇅ TROCA', 170, 170);
  ctx.textAlign = 'left';

  // Suplente slot
  ctx.fillStyle = '#F8FAFC';
  roundRectPath(ctx, 42, 184, 256, 56, 12);
  ctx.fill();
  ctx.strokeStyle = '#CBD5E1';
  ctx.stroke();
  ctx.fillStyle = '#64748B';
  ctx.font = '800 10px "JetBrains Mono", monospace';
  ctx.fillText('SUPLENTE (FORA DO BANCO)', 54, 202);
  ctx.fillStyle = '#0F172A';
  ctx.font = '800 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(swapped ? 'Lucas Silva · OVR 77' : '⚡ Pedro Henrique · OVR 82', 54, 224);

  ctx.fillStyle = '#64748B';
  ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Clique no reserva e depois no suplente', 44, 266);

  // Right Top Card: 5-Round Training (+1 OVR)
  ctx.fillStyle = '#FFFFFF';
  roundRectPath(ctx, 328, 54, 284, 114, 16);
  ctx.fill();
  if (step === 2) {
    ctx.strokeStyle = '#10B981';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  ctx.fillStyle = '#0F172A';
  ctx.font = '800 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('2 · Treino Longo (5 Rodadas)', 342, 78);

  const trainRounds = Math.min(5, Math.max(1, Math.floor(((t - 0.2) / 0.5) * 5) + 1));
  const doneTrain = t >= 0.65;
  ctx.fillStyle = doneTrain ? '#059669' : '#334155';
  ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    doneTrain ? '✓ Concluído! OVR 81 → 82 (+1 OVR)' : `Progresso: Rodada ${trainRounds} de 5`,
    342,
    102
  );

  // 5 segmented training blocks
  for (let i = 0; i < 5; i++) {
    const activeBlock = doneTrain || i < trainRounds;
    ctx.fillStyle = activeBlock ? '#10B981' : '#E2E8F0';
    roundRectPath(ctx, 342 + i * 52, 116, 46, 14, 5);
    ctx.fill();
  }
  ctx.fillStyle = '#64748B';
  ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Evolui +1 OVR após 5 rodadas jogadas', 342, 152);

  // Right Bottom Card: 50% Quick Sell vs Custom Price
  ctx.fillStyle = '#FFFFFF';
  roundRectPath(ctx, 328, 178, 284, 110, 16);
  ctx.fill();
  if (step === 3) {
    ctx.strokeStyle = '#10B981';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  ctx.fillStyle = '#0F172A';
  ctx.font = '800 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('3 · Venda Rápida ou Mercado', 342, 202);

  // Venda rápida 50% pill
  ctx.fillStyle = '#FEF3C7';
  roundRectPath(ctx, 342, 214, 124, 56, 10);
  ctx.fill();
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#92400E';
  ctx.font = '800 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Venda 50%', 354, 236);
  ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Caixa na hora', 354, 254);

  // Anunciar pill
  ctx.fillStyle = '#ECFDF5';
  roundRectPath(ctx, 474, 214, 124, 56, 10);
  ctx.fill();
  ctx.strokeStyle = '#10B981';
  ctx.stroke();
  ctx.fillStyle = '#065F46';
  ctx.font = '800 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Anunciar', 486, 236);
  ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Preço livre', 486, 254);
}

function drawSceneInstructionsCraque(
  ctx: CanvasRenderingContext2D,
  t: number,
  clockSec: number
) {
  const autoApplied = t > 0.55;

  // Left: Tactical Mini-Pitch showing Haaland + Mbappé + Defender roles
  ctx.fillStyle = '#059669';
  roundRectPath(ctx, 28, 54, 286, 234, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1.8;
  ctx.strokeRect(42, 68, 258, 206);
  // Opponent penalty box on top
  ctx.strokeRect(102, 68, 138, 54);
  ctx.beginPath();
  ctx.moveTo(42, 171);
  ctx.lineTo(300, 171);
  ctx.stroke();

  // Animated Haaland waiting inside the box (subtle bobbing/header pose)
  const hY = 95 + Math.sin(clockSec * 4) * 3;
  ctx.beginPath();
  ctx.arc(171, hY, 13, 0, Math.PI * 2);
  ctx.fillStyle = '#FBBF24';
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#0F172A';
  ctx.font = '800 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('9', 171, hY + 4);

  // Haaland star tag
  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  roundRectPath(ctx, 108, 114, 126, 20, 6);
  ctx.fill();
  ctx.fillStyle = '#FDE68A';
  ctx.font = '800 9.5px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('⭐ Haaland: Área & Cabeça', 171, 127);

  // Animated Mbappé sprinting from wing into behind the line
  const burst = (clockSec * 0.8) % 1;
  const mX = 82 + burst * 28;
  const mY = 175 - burst * 56;
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.8)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(78, 182);
  ctx.lineTo(mX, mY);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.beginPath();
  ctx.arc(mX, mY, 12, 0, Math.PI * 2);
  ctx.fillStyle = '#38BDF8';
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#0F172A';
  ctx.font = '800 10px "JetBrains Mono", monospace';
  ctx.fillText('7', mX, mY + 4);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  roundRectPath(ctx, 48, 188, 124, 20, 6);
  ctx.fill();
  ctx.fillStyle = '#7DD3FC';
  ctx.font = '800 9.5px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('⚡ Mbappé: Infiltra Rápido', 110, 201);

  // Tough Center-Back breaking tackles
  ctx.beginPath();
  ctx.arc(218, 236, 12, 0, Math.PI * 2);
  ctx.fillStyle = '#F43F5E';
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 10px "JetBrains Mono", monospace';
  ctx.fillText('4', 218, 240);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  roundRectPath(ctx, 138, 251, 152, 20, 6);
  ctx.fill();
  ctx.fillStyle = '#FDA4AF';
  ctx.font = '800 9.5px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('💥 Zagueiro: Quebra Marcação', 214, 264);
  ctx.textAlign = 'left';

  // Right Card: Instruction Picker + 1-Click Auto Craques
  ctx.fillStyle = '#FFFFFF';
  roundRectPath(ctx, 326, 54, 286, 234, 18);
  ctx.fill();

  ctx.fillStyle = '#0F172A';
  ctx.font = '800 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Instruções Individuais + Modo Craque', 342, 80);

  const cards = [
    ['⭐ Modo Craque (Personalizado)', 'Usa o ponto forte real de cada astro', '#FEF3C7', '#F59E0B', '#92400E'],
    ['🎯 Ficar no Ataque / Esperar Área', 'Centroavante não volta e decide na área', '#ECFDF5', '#10B981', '#065F46'],
    ['🔥 Chutar Mais / Marcação Dura', 'Mais bombas de fora ou bote firme atrás', '#EFF6FF', '#3B82F6', '#1E3A8A'],
  ] as const;

  cards.forEach(([title, sub, bgCol, brCol, txtCol], idx) => {
    const y = 94 + idx * 46;
    ctx.fillStyle = bgCol;
    roundRectPath(ctx, 342, y, 254, 38, 9);
    ctx.fill();
    ctx.strokeStyle = brCol;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = txtCol;
    ctx.font = '800 11px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(title, 352, y + 16);
    ctx.fillStyle = '#475569';
    ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(sub, 352, y + 30);
  });

  // 1-Click Auto Craques Button
  ctx.fillStyle = autoApplied ? '#10B981' : '#0F172A';
  roundRectPath(ctx, 342, 236, 254, 38, 10);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 12px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    autoApplied ? '✓ 11 Instruções & Craques Ativados!' : '⭐ Sugerir Ideais + Craques (1 Clique)',
    469,
    259
  );
  ctx.textAlign = 'left';
}

function drawSceneTactics(ctx: CanvasRenderingContext2D, t: number) {
  ctx.fillStyle = '#FFFFFF';
  roundRectPath(ctx, 28, 54, 584, 234, 18);
  ctx.fill();

  // Left: Mini tactical pitch
  ctx.fillStyle = '#059669';
  roundRectPath(ctx, 44, 70, 240, 202, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(54, 78, 220, 186);

  const shift = Math.min(1, Math.max(0, (t - 0.35) * 3.5));
  const posA = [
    [164, 244],
    [98, 205],
    [142, 212],
    [186, 212],
    [230, 205],
    [114, 162],
    [164, 168],
    [214, 162],
    [104, 114],
    [164, 106],
    [224, 114],
  ];
  const posB = [
    [164, 244],
    [108, 212],
    [164, 216],
    [220, 212],
    [88, 165],
    [126, 170],
    [164, 154],
    [202, 170],
    [240, 165],
    [134, 112],
    [194, 112],
  ];

  posA.forEach(([x1, y1], i) => {
    const [x2, y2] = posB[i];
    const x = x1 + (x2 - x1) * shift;
    const y = y1 + (y2 - y1) * shift;
    ctx.beginPath();
    ctx.arc(x, y, 7.5, 0, Math.PI * 2);
    ctx.fillStyle = i === 0 ? '#FBBF24' : '#FFFFFF';
    ctx.fill();
  });

  // Right: Spy Report + Anti-Rival actions
  ctx.fillStyle = '#FEF3C7';
  roundRectPath(ctx, 300, 70, 296, 68, 12);
  ctx.fill();
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#92400E';
  ctx.font = '800 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('🔍 ESPIÃO · ESTRATÉGIA DO ÚLTIMO JOGO', 312, 91);
  ctx.fillStyle = '#78350F';
  ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Mostra os % recentes (4-3-3 · Posse).', 312, 110);
  ctx.fillText('⚠ O rival pode mudar antes da partida!', 312, 126);

  ctx.fillStyle = '#ECFDF5';
  roundRectPath(ctx, 300, 148, 296, 54, 12);
  ctx.fill();
  ctx.strokeStyle = '#10B981';
  ctx.stroke();
  ctx.fillStyle = '#065F46';
  ctx.font = '800 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    shift > 0.3 ? '✓ Vantagem Tática: +14% no duelo!' : '⚔ Comparativo atual: -6% (Ajuste já)',
    314,
    171
  );
  ctx.fillStyle = '#047857';
  ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Formação: ' + (shift > 0.3 ? '3-5-2 Contra-ataque' : '4-3-3 Padrão'), 314, 190);

  ctx.fillStyle = shift > 0.3 ? '#10B981' : '#0F172A';
  roundRectPath(ctx, 300, 212, 296, 60, 12);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    shift > 0.3 ? '✓ Contra-Tática + Marcação #10 Ativa!' : '⚡ Aplicar Contra-Tática em 1 Clique',
    316,
    238
  );
  ctx.fillStyle = '#A7F3D0';
  ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Inclui marcação individual no craque rival', 316, 256);
}

function drawSceneMatchLive(ctx: CanvasRenderingContext2D, t: number, clockSec: number) {
  // Stadium stands + Animated Ola wave around pitch!
  ctx.fillStyle = '#0F172A';
  roundRectPath(ctx, 28, 52, 584, 238, 18);
  ctx.fill();

  // Crowd doing "Ola" wave along top stand
  for (let i = 0; i < 34; i++) {
    const wave = Math.max(0, Math.sin(clockSec * 5 - i * 0.35));
    const cx = 48 + i * 16;
    const cy = 66 - wave * 5;
    ctx.beginPath();
    ctx.arc(cx, cy, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = i % 3 === 0 ? '#34D399' : i % 3 === 1 ? '#FBBF24' : '#E2E8F0';
    ctx.fill();
  }

  // Pitch surface inside Arena
  ctx.fillStyle = '#047857';
  roundRectPath(ctx, 42, 78, 556, 170, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(56, 88, 528, 150);
  ctx.beginPath();
  ctx.moveTo(320, 88);
  ctx.lineTo(320, 238);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(320, 163, 30, 0, Math.PI * 2);
  ctx.stroke();

  // Realistic GK save animation on the right goal
  const dive = Math.sin(clockSec * 3.2) * 14;
  ctx.fillStyle = '#F97316';
  ctx.beginPath();
  ctx.arc(572, 163 + dive, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.stroke();

  // Players moving
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.arc(135 + i * 44, 118 + ((i * 31) % 85), 8, 0, Math.PI * 2);
    ctx.fillStyle = '#34D399';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(360 + i * 40, 115 + ((i * 37) % 85), 8, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
  }

  // Ball & Save badge
  const bx = 480 + Math.sin(clockSec * 3.2) * 70;
  const by = 163 + dive * 0.7;
  ctx.beginPath();
  ctx.arc(bx, by, 5.5, 0, Math.PI * 2);
  ctx.fillStyle = '#FBBF24';
  ctx.fill();

  ctx.fillStyle = 'rgba(2, 6, 23, 0.86)';
  roundRectPath(ctx, 418, 92, 160, 24, 7);
  ctx.fill();
  ctx.fillStyle = '#FDE68A';
  ctx.font = '800 10px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('🧤 Goleiro voa e espalma!', 428, 108);

  // Calm Bench Order card (replaces old rushed play buttons)
  const chosen = t > 0.62;
  ctx.fillStyle = chosen ? '#065F46' : '#FFFFFF';
  roundRectPath(ctx, 42, 198, 340, 82, 12);
  ctx.fill();
  ctx.strokeStyle = '#10B981';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = chosen ? '#A7F3D0' : '#065F46';
  ctx.font = '800 10px "JetBrains Mono", monospace';
  ctx.fillText(
    chosen
      ? '✓ ORDEM DO BANCO ATIVA (8 MIN) · +R$ 0,25M'
      : '📋 AJUSTE DO BANCO · ESCOLHA COM CALMA (14s)',
    54,
    218
  );

  const opts = ['🔥 Pressão', '🎯 Cruzar Área', '🛡️ Fechar Casa'];
  opts.forEach((lbl, idx) => {
    const activeOpt = chosen && idx === 1;
    ctx.fillStyle = activeOpt ? '#10B981' : chosen ? 'rgba(255,255,255,0.12)' : '#F1F5F9';
    roundRectPath(ctx, 54 + idx * 108, 230, 100, 36, 8);
    ctx.fill();
    ctx.fillStyle = activeOpt || chosen ? '#FFFFFF' : '#0F172A';
    ctx.font = '800 10.5px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(lbl, 104 + idx * 108, 252);
  });
  ctx.textAlign = 'left';

  // Arena Mode badge on bottom right
  ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
  roundRectPath(ctx, 396, 224, 202, 54, 10);
  ctx.fill();
  ctx.strokeStyle = '#34D399';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('🏟️ MODO ARENA TELA CHEIA', 408, 246);
  ctx.fillStyle = '#A7F3D0';
  ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Torcida, Ola & Aba Individuais', 408, 264);
}

function drawSceneHalftimePenalties(
  ctx: CanvasRenderingContext2D,
  t: number,
  clockSec: number
) {
  if (t <= 0.5) {
    // Secret Halftime Panel
    ctx.fillStyle = '#047857';
    roundRectPath(ctx, 28, 54, 584, 234, 18);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    roundRectPath(ctx, 96, 68, 448, 206, 18);
    ctx.fill();
    ctx.strokeStyle = '#10B981';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#065F46';
    roundRectPath(ctx, 96, 68, 448, 44, 18);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 14px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('INTERVALO SECRETO (45\' / 20\') · 1 x 0', 118, 95);

    ctx.fillStyle = '#ECFDF5';
    roundRectPath(ctx, 116, 124, 408, 38, 10);
    ctx.fill();
    ctx.fillStyle = '#047857';
    ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('🔒 Trocas e ajustes ficam ocultos até o 2º tempo iniciar!', 130, 147);

    const tabs = ['1. Formação', '2. Tática', '3. Até 3 Trocas'];
    tabs.forEach((lbl, idx) => {
      ctx.fillStyle = idx === 2 ? '#10B981' : '#F1F5F9';
      roundRectPath(ctx, 116 + idx * 138, 174, 130, 34, 8);
      ctx.fill();
      ctx.fillStyle = idx === 2 ? '#FFFFFF' : '#334155';
      ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(lbl, 181 + idx * 138, 195);
    });
    ctx.textAlign = 'left';

    ctx.fillStyle = '#059669';
    roundRectPath(ctx, 116, 220, 408, 38, 10);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 13px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Confirmar e Voltar para o 2º Tempo', 320, 244);
    ctx.textAlign = 'left';
  } else {
    // 3D Penalty Shootout visual
    ctx.fillStyle = '#064E3B';
    roundRectPath(ctx, 28, 54, 584, 234, 18);
    ctx.fill();

    // Stadium perspective goal frame
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 4;
    ctx.strokeRect(170, 78, 300, 118);

    // Goal net grid
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1;
    for (let x = 190; x < 470; x += 20) {
      ctx.beginPath();
      ctx.moveTo(x, 78);
      ctx.lineTo(x, 196);
      ctx.stroke();
    }
    for (let y = 94; y < 196; y += 18) {
      ctx.beginPath();
      ctx.moveTo(170, y);
      ctx.lineTo(470, y);
      ctx.stroke();
    }

    // Keeper diving left while user aims top-right
    const phase = (t - 0.5) * 2;
    const diveX = 320 - Math.min(1, phase * 1.4) * 78;
    ctx.fillStyle = '#F97316';
    ctx.beginPath();
    ctx.arc(diveX, 152, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Target crosshair in top-right corner
    ctx.strokeStyle = '#FDE68A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(432, 106, 16, 0, Math.PI * 2);
    ctx.stroke();

    // Ball flying toward target
    const ballP = Math.min(1, Math.max(0, (phase - 0.15) * 1.5));
    const bx = 320 + (432 - 320) * ballP;
    const by = 258 + (106 - 258) * ballP;
    const bSize = 11 - ballP * 4;
    ctx.beginPath();
    ctx.arc(bx, by, bSize, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#0F172A';
    ctx.stroke();

    // Scoreboard strip
    ctx.fillStyle = 'rgba(2, 6, 23, 0.84)';
    roundRectPath(ctx, 130, 224, 380, 48, 12);
    ctx.fill();
    ctx.fillStyle = '#FDE68A';
    ctx.font = '800 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('⚽ PÊNALTIS 3D · MATA-MATA EMPATADO', 320, 243);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Escolha canto e força pra bater — e onde pular pra defender!', 320, 261);
    ctx.textAlign = 'left';
    void clockSec;
  }
}

function drawSceneMarketAndLibertadora(ctx: CanvasRenderingContext2D, t: number) {
  // Left Card: Mercado Aberto + Footer Notification
  ctx.fillStyle = '#FFFFFF';
  roundRectPath(ctx, 28, 56, 286, 230, 18);
  ctx.fill();

  ctx.fillStyle = '#ECFDF5';
  roundRectPath(ctx, 44, 70, 146, 22, 6);
  ctx.fill();
  ctx.fillStyle = '#065F46';
  ctx.font = '800 10px "JetBrains Mono", monospace';
  ctx.fillText('MERCADO ABERTO', 52, 85);

  ctx.fillStyle = '#0F172A';
  ctx.font = '800 14px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Vinícius Jr · 90 OVR', 44, 114);
  ctx.fillStyle = '#64748B';
  ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Livres acompanham o caixa da sala.', 44, 134);
  ctx.fillText('Cartas de rivais mantêm preço livre.', 44, 150);

  ctx.fillStyle = '#059669';
  roundRectPath(ctx, 44, 168, 254, 42, 10);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 12px "JetBrains Mono", monospace';
  ctx.fillText('Comprar Reforço: R$ 84M', 58, 193);

  const showToast = t > 0.35;
  ctx.fillStyle = showToast ? '#065F46' : '#F1F5F9';
  roundRectPath(ctx, 44, 222, 254, 48, 10);
  ctx.fill();
  ctx.fillStyle = showToast ? '#A7F3D0' : '#475569';
  ctx.font = '700 10.5px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    showToast ? '🛒 Aviso no rodapé ao vivo:' : '🛒 Compras avisam no rodapé:',
    54,
    241
  );
  ctx.fillStyle = showToast ? '#FFFFFF' : '#334155';
  ctx.fillText('"Vinícius Jr fechado por R$ 84M!"', 54, 258);

  // Right Card: 12 Rodadas, G-4 & Copa Libertadora
  ctx.fillStyle = '#064E3B';
  roundRectPath(ctx, 328, 56, 284, 230, 18);
  ctx.fill();
  ctx.strokeStyle = '#FBBF24';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('12 Rodadas · Zona G-4', 344, 82);

  const rows = [
    ['1º  Seu Clube', '24 pts'],
    ['2º  Rubro FC', '21 pts'],
    ['3º  Alviverde', '19 pts'],
    ['4º  Galo Real', '17 pts'],
  ];
  rows.forEach(([name, pts], idx) => {
    const y = 94 + idx * 28;
    const isMe = idx === 0;
    ctx.fillStyle = isMe ? '#10B981' : 'rgba(255,255,255,0.1)';
    roundRectPath(ctx, 344, y, 252, 24, 6);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = isMe
      ? '800 11px "Plus Jakarta Sans", sans-serif'
      : '600 11px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(name, 354, y + 16);
    ctx.fillText(pts, 548, y + 16);
  });

  // Trophy banner at bottom of right card
  const glow = 1 + 0.03 * Math.sin(t * Math.PI * 6);
  ctx.save();
  ctx.translate(470, 245);
  ctx.scale(glow, glow);
  ctx.fillStyle = '#FBBF24';
  roundRectPath(ctx, -126, -24, 252, 48, 10);
  ctx.fill();
  ctx.fillStyle = '#0F172A';
  ctx.font = '800 12px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('🏆 COPA LIBERTADORA!', 0, -3);
  ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('G-4 ganha caixa + vaga nos Grupos', 0, 14);
  ctx.restore();
  ctx.textAlign = 'left';
}
