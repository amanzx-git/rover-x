import type { Standing } from '../../shared/mission'

function timeLabel(seconds: number) {
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')
}

export function CompetitionRankings({ standings, playerId, ended = false }: { standings: Standing[]; playerId?: string; ended?: boolean }) {
  return <ol className="lobby-teams live-rankings" aria-label="Competition rankings">
    {standings.map((team, index) => <li key={team.id}>
      <span>{index + 1}</span>
      <div><strong style={{ borderLeftColor: team.color }}>Team {String(team.teamNumber).padStart(2, '0')} · {team.teamName}{team.id === playerId ? ' · You' : ''}</strong>
        <small>{team.schoolName} · {team.region}</small>
        <small>{team.progress}% · {team.completedAt === null ? (ended ? 'Did not finish' : 'In progress') : 'Finished in ' + timeLabel(team.completedAt)} · {team.respawns} respawns</small>
      </div>
      <strong>{team.score} XP</strong>
    </li>)}
  </ol>
}
