package com.example.myfirstappp.data

import java.util.UUID

enum class Sport { FOOTBALL, FUTSAL, BASKETBALL }

data class Player(
    val id: String = UUID.randomUUID().toString(),
    var name: String,
    var number: Int,
    var isSubstitute: Boolean = false,
    var hasYellowCard: Boolean = false,
    var hasRedCard: Boolean = false,
    var notifications: String = "" // Para exibir emojis de gols/faltas sobre o jogador
)

data class Team(
    val id: String = UUID.randomUUID().toString(),
    var name: String,
    var color: Long = 0xFF007AFF, // Azul padrão
    var formation: String = "4-3-3",
    var logo: String = "🛡️", // Escudo / Logo do time
    var players: MutableList<Player>
) {
    val starters: List<Player> get() = players.filter { !it.isSubstitute }
    val substitutes: List<Player> get() = players.filter { it.isSubstitute }
}

sealed class MatchEvent {
    abstract val timestamp: Long
    abstract val timeDisplay: String

    data class Goal(
        val player: Player,
        val teamId: String,
        override val timestamp: Long = System.currentTimeMillis(),
        override val timeDisplay: String = "Agora"
    ) : MatchEvent()

    data class YellowCard(
        val player: Player,
        override val timestamp: Long = System.currentTimeMillis(),
        override val timeDisplay: String = "Agora"
    ) : MatchEvent()

    data class RedCard(
        val player: Player,
        override val timestamp: Long = System.currentTimeMillis(),
        override val timeDisplay: String = "Agora"
    ) : MatchEvent()

    data class Foul(
        val player: Player,
        override val timestamp: Long = System.currentTimeMillis(),
        override val timeDisplay: String = "Agora"
    ) : MatchEvent()

    data class Penalty(
        val player: Player,
        override val timestamp: Long = System.currentTimeMillis(),
        override val timeDisplay: String = "Agora"
    ) : MatchEvent()

    data class Substitution(
        val playerOut: Player,
        val playerIn: Player,
        override val timestamp: Long = System.currentTimeMillis(),
        override val timeDisplay: String = "Agora"
    ) : MatchEvent()
}

data class Match(
    val id: String = UUID.randomUUID().toString(),
    val homeTeam: Team,
    val awayTeam: Team,
    var homeScore: Int = 0,
    var awayScore: Int = 0,
    val events: MutableList<MatchEvent> = mutableListOf(),
    var isFinished: Boolean = false,
    val date: Long = System.currentTimeMillis(),
    val sport: Sport = Sport.FOOTBALL,
    val userId: String? = null
)
