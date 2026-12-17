import React from 'react';
import { Award, FastForward, SkipForward, Trophy } from 'lucide-react';
import { AdminSettings, Club, MainTab, Room } from '../types/game';
import { getLibertadoresBonuses, getSortedStandings } from '../utils/engine';
import { getGoalDiff } from '../utils/formatters';
import { ClubCrest } from './ClubCrest';

interface TableViewProps {
  room: Room;
  userClub: Club;
  adminSettings: AdminSettings;
  userQualifiedForLibertadores?: boolean;
  onAdvanceRound: () => void;
  onSimulateToEnd: () => void;
  onNavigateTab: (tab: MainTab) => void;
  onOpenLibertadores?: () => void;
}

export const TableView: React.FC<TableViewProps> = ({
  room,
  userClub,
  adminSettings,
  userQualifiedForLibertadores = false,
  onAdvanceRound,
  onSimulateToEnd,
  onNavigateTab,
  onOpenLibertadores,
}) => {
  const standings = getSortedStandings(room.clubs);
  const bonuses = getLibertadoresBonuses(adminSettings);
  const userRank = standings.findIndex((c) => c.id === userClub.id) + 1;
  const userInG4 = userRank > 0 && userRank <= 4;

  const compLabel =
    room.competition === 'CHAMPIONS' ? 'Copa dos Campeões' : 'Brasileirão';

  const topScorers = room.clubs
    .flatMap((c) =>
      c.players.map((p) => ({
        player: p,
        clubShort: c.identity.shortName,
        identity: c.identity,
      }))
    )
    .filter((item) => item.player.goalsScored > 0)
    .sort((a, b) => b.player.goalsScored - a.player.goalsScored)
    .slice(0, 6);

  return (
    <div className="space-y-4 pb-6">
      {/* Compact Header & Controls */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-emerald-700">
            {compLabel} · Rodada{' '}
            <span className="font-mono tabular-nums">
              {room.currentRound}/{room.totalRounds}
            </span>
          </p>
          <h2 className="text-xl font-extrabold text-slate-900">
            Classificação · {room.name}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-white text-slate-900 shadow-2xs whitespace-nowrap"
            >
              Classificação
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('JOGOS')}
              className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-600 hover:text-slate-900 whitespace-nowrap"
            >
              Jogos
            </button>
          </div>

          <button
            type="button"
            disabled={room.status === 'FINISHED'}
            onClick={onAdvanceRound}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
              room.status === 'FINISHED'
                ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                : 'bg-emerald-600 hover:bg-emerald-700 text-white'
            }`}
          >
            <FastForward className="w-3.5 h-3.5" />
            Avançar Rodada
          </button>

          <button
            type="button"
            disabled={room.status === 'FINISHED'}
            onClick={onSimulateToEnd}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
              room.status === 'FINISHED'
                ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                : 'border border-slate-200 bg-white hover:bg-slate-50 text-slate-800'
            }`}
          >
            <SkipForward className="w-3.5 h-3.5 text-emerald-700" />
            Simular até Fim
          </button>
        </div>
      </div>

      {/* Clickable Qualification Prompt when Brasileirão ends and user made G-4 */}
      {room.status === 'FINISHED' && (userInG4 || userQualifiedForLibertadores) && onOpenLibertadores && (
        <button
          type="button"
          onClick={onOpenLibertadores}
          className="w-full text-left rounded-2xl bg-gradient-to-r from-[#064E3B] via-[#065F46] to-[#047857] hover:brightness-105 text-white p-4 sm:p-5 border border-amber-300/60 shadow-md flex flex-wrap items-center justify-between gap-3 transition-all"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center shrink-0">
              <Trophy className="w-6 h-6" />
            </div>
            <div>
              <p className="text-base sm:text-lg font-extrabold text-white">
                Você passou para a Copa Libertadora!
              </p>
              <p className="text-xs sm:text-sm text-emerald-100">
                {userRank}º lugar no G-4 · Bônus +{bonuses[Math.max(0, userRank - 1)] ?? bonuses[3]}M · Clique para entrar no chaveamento
              </p>
            </div>
          </div>
          <span className="px-4 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold whitespace-nowrap">
            Entrar na Libertadora →
          </span>
        </button>
      )}

      {/* Clean Championship Standings Table */}
      <section className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
        <div className="bg-[#065F46] text-white px-4 sm:px-5 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-300 shrink-0" />
            <h3 className="text-sm font-extrabold">Tabela · G-4 vai à Libertadora</h3>
          </div>
          <span className="text-xs font-mono text-emerald-100 tabular-nums">
            Sua pos: {userRank}º
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-2.5 pl-4 pr-2 w-10 text-center">#</th>
                <th className="py-2.5 px-2">Clube</th>
                <th className="py-2.5 px-2.5 text-center bg-emerald-50/60 text-emerald-900">P</th>
                <th className="py-2.5 px-2 text-center">J</th>
                <th className="py-2.5 px-2 text-center">V</th>
                <th className="py-2.5 px-2 hidden sm:table-cell text-center">E</th>
                <th className="py-2.5 px-2 hidden sm:table-cell text-center">D</th>
                <th className="py-2.5 px-2 text-center">SG</th>
                <th className="py-2.5 pl-2 pr-4 hidden sm:table-cell text-right">Últimas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {standings.map((club, index) => {
                const rank = index + 1;
                const isUser = club.id === userClub.id;
                const inG4 = rank <= 4;
                const sg = club.goalsFor - club.goalsAgainst;

                return (
                  <React.Fragment key={club.id}>
                    <tr
                      className={
                        isUser
                          ? 'bg-emerald-50/90 font-semibold'
                          : inG4
                          ? 'bg-emerald-50/20 hover:bg-slate-50/80'
                          : 'hover:bg-slate-50/70'
                      }
                    >
                      <td className="py-2.5 pl-4 pr-2 text-center">
                        <span
                          className={`inline-flex items-center justify-center w-6 h-6 rounded-md text-xs font-mono font-extrabold tabular-nums ${
                            rank === 1
                              ? 'bg-amber-400 text-slate-950'
                              : inG4
                              ? 'bg-emerald-600 text-white'
                              : 'text-slate-500'
                          }`}
                        >
                          {rank}
                        </span>
                      </td>
                      <td className="py-2.5 px-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ClubCrest identity={club.identity} size={26} />
                          <div className="min-w-0 flex items-center gap-1.5">
                            <span className="text-sm font-bold text-slate-900 truncate">
                              {club.identity.shortName}
                            </span>
                            {isUser && (
                              <span className="text-[11px] font-bold text-emerald-700 shrink-0">
                                (Você)
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-2.5 text-center font-extrabold text-slate-950 bg-emerald-50/40 font-mono tabular-nums">
                        {club.points}
                      </td>
                      <td className="py-2.5 px-2 text-center text-slate-600 font-mono tabular-nums">
                        {club.played}
                      </td>
                      <td className="py-2.5 px-2 text-center text-slate-700 font-mono tabular-nums">
                        {club.wins}
                      </td>
                      <td className="py-2.5 px-2 hidden sm:table-cell text-center text-slate-500 font-mono tabular-nums">
                        {club.draws}
                      </td>
                      <td className="py-2.5 px-2 hidden sm:table-cell text-center text-slate-500 font-mono tabular-nums">
                        {club.losses}
                      </td>
                      <td
                        className={`py-2.5 px-2 text-center font-bold font-mono tabular-nums ${
                          sg > 0
                            ? 'text-emerald-700'
                            : sg < 0
                            ? 'text-rose-600'
                            : 'text-slate-600'
                        }`}
                      >
                        {getGoalDiff(club.goalsFor, club.goalsAgainst)}
                      </td>
                      <td className="py-2.5 pl-2 pr-4 hidden sm:table-cell">
                        <div className="flex items-center justify-end gap-1">
                          {club.form.length === 0 ? (
                            <span className="text-xs text-slate-300 font-mono">—</span>
                          ) : (
                            club.form.slice(-4).map((res, rIdx) => (
                              <span
                                key={`${club.id}-f-${rIdx}`}
                                className={`w-5 h-5 rounded text-[10px] font-mono font-extrabold inline-flex items-center justify-center ${
                                  res === 'V'
                                    ? 'bg-emerald-600 text-white'
                                    : res === 'E'
                                    ? 'bg-slate-200 text-slate-700'
                                    : 'bg-rose-100 text-rose-700'
                                }`}
                              >
                                {res}
                              </span>
                            ))
                          )}
                        </div>
                      </td>
                    </tr>
                    {rank === 4 && standings.length > 4 && (
                      <tr>
                        <td
                          colSpan={9}
                          className="h-0.5 bg-emerald-300/80 p-0"
                          aria-hidden="true"
                        />
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="px-4 sm:px-5 py-3 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <span className="font-semibold">Bônus G-4 para a Libertadora</span>
          <span className="font-mono tabular-nums font-bold text-emerald-800">
            1º +{bonuses[0]}M · 2º +{bonuses[1]}M · 3º +{bonuses[2]}M · 4º +{bonuses[3]}M
          </span>
        </div>
      </section>

      {/* Compact Top Scorers */}
      {topScorers.length > 0 && (
        <section className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-amber-500 shrink-0" />
            <h3 className="text-sm font-extrabold text-slate-900">Artilharia</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {topScorers.map((item, idx) => (
              <div
                key={item.player.id}
                className="flex items-center justify-between px-3 py-2 rounded-xl border border-slate-100 bg-slate-50/60"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-5 text-center font-mono text-xs font-extrabold text-slate-400 tabular-nums">
                    {idx + 1}º
                  </span>
                  <ClubCrest identity={item.identity} size={22} />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {item.player.shortName}
                    </p>
                    <p className="text-[10px] text-slate-500 truncate">{item.clubShort}</p>
                  </div>
                </div>
                <span className="font-mono text-xs font-extrabold text-emerald-700 tabular-nums shrink-0">
                  {item.player.goalsScored} gols
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
