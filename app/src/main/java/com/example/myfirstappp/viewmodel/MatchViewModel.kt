package com.example.myfirstappp.viewmodel

import android.content.Context
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.myfirstappp.data.AuthRequest
import com.example.myfirstappp.data.Match
import com.example.myfirstappp.data.MatchEvent
import com.example.myfirstappp.data.Player
import com.example.myfirstappp.data.Sport
import com.example.myfirstappp.data.Team
import com.example.myfirstappp.data.UserSession
import com.example.myfirstappp.data.local.SessionManager
import com.example.myfirstappp.data.remote.SupabaseRepository
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

class MatchViewModel : ViewModel() {
    private var sessionManager: SessionManager? = null

    private val _currentUser = MutableStateFlow<UserSession?>(null)
    val currentUser: StateFlow<UserSession?> = _currentUser.asStateFlow()

    // Banco de dados em memória temporário
    private val _pastMatches = MutableStateFlow<List<Match>>(emptyList())
    val pastMatches: StateFlow<List<Match>> = _pastMatches.asStateFlow()

    private val _currentMatch = MutableStateFlow<Match?>(null)
    val currentMatch: StateFlow<Match?> = _currentMatch.asStateFlow()

    fun initSession(context: Context) {
        if (sessionManager == null) {
            sessionManager = SessionManager(context.applicationContext)
            _currentUser.value = sessionManager?.getSession()
        }
    }

    fun login(authRequest: AuthRequest, onSuccess: () -> Unit, onError: (String) -> Unit) {
        viewModelScope.launch {
            val result = SupabaseRepository.signIn(authRequest)
            result.fold(
                onSuccess = { authResponse ->
                    val token = authResponse.accessToken
                    val user = authResponse.user
                    if (token != null && user != null) {
                        val session = UserSession(
                            userId = user.id,
                            email = user.email ?: authRequest.email,
                            accessToken = token,
                            refreshToken = authResponse.refreshToken ?: ""
                        )
                        _currentUser.value = session
                        sessionManager?.saveSession(session)
                        onSuccess()
                    } else {
                        onError("Resposta inválida do servidor.")
                    }
                },
                onFailure = { error ->
                    onError(error.localizedMessage ?: "Erro ao fazer login.")
                }
            )
        }
    }

    fun register(authRequest: AuthRequest, onSuccess: (String) -> Unit, onError: (String) -> Unit) {
        viewModelScope.launch {
            val result = SupabaseRepository.signUp(authRequest)
            result.fold(
                onSuccess = { authResponse ->
                    val token = authResponse.accessToken
                    val user = authResponse.user
                    if (token != null && user != null) {
                        val session = UserSession(
                            userId = user.id,
                            email = user.email ?: authRequest.email,
                            accessToken = token,
                            refreshToken = authResponse.refreshToken ?: ""
                        )
                        _currentUser.value = session
                        sessionManager?.saveSession(session)
                        onSuccess("Conta criada com sucesso!")
                    } else if (user != null) {
                        onSuccess("Conta criada! Por favor, verifique seu e-mail para confirmar a conta.")
                    } else {
                        onSuccess("Conta criada com sucesso! Faça login para continuar.")
                    }
                },
                onFailure = { error ->
                    onError(error.localizedMessage ?: "Erro ao cadastrar conta.")
                }
            )
        }
    }

    fun logout() {
        sessionManager?.clearSession()
        _currentUser.value = null
    }

    fun startNewMatch(sport: Sport = Sport.FOOTBALL) {
        val startersCount = if (sport == Sport.FOOTBALL) 11 else 5
        val totalPlayers = if (sport == Sport.FOOTBALL) 15 else 10
        val defaultFormation = when (sport) {
            Sport.FOOTBALL -> "4-3-3"
            Sport.FUTSAL -> "1-2-1"
            Sport.BASKETBALL -> "Padrão"
        }

        val homePlayers = MutableList(totalPlayers) { Player(name = "Casa ${it+1}", number = it + 1, isSubstitute = it >= startersCount) }
        val awayPlayers = MutableList(totalPlayers) { Player(name = "Visitante ${it+1}", number = it + 1, isSubstitute = it >= startersCount) }
        
        val newMatch = Match(
            homeTeam = Team(name = "Time da Casa", color = 0xFF0A84FF, formation = defaultFormation, players = homePlayers),
            awayTeam = Team(name = "Time Visitante", color = 0xFFFF453A, formation = defaultFormation, players = awayPlayers),
            sport = sport,
            userId = _currentUser.value?.userId
        )
        
        _currentMatch.value = newMatch
    }

    fun addEvent(event: MatchEvent) {
        val match = _currentMatch.value ?: return
        
        val oldPlayer = when (event) {
            is MatchEvent.Goal -> event.player
            is MatchEvent.YellowCard -> event.player
            is MatchEvent.RedCard -> event.player
            is MatchEvent.Foul -> event.player
            is MatchEvent.Penalty -> event.player
            is MatchEvent.Substitution -> event.playerOut
        }
        
        val newPlayer = oldPlayer.copy()

        when (event) {
            is MatchEvent.Goal -> {
                newPlayer.notifications = "⚽ " + newPlayer.notifications
                if (match.homeTeam.id == event.teamId) {
                    match.homeScore++
                } else {
                    match.awayScore++
                }
            }
            is MatchEvent.YellowCard -> {
                newPlayer.hasYellowCard = true
                newPlayer.notifications = "🟨 " + newPlayer.notifications
            }
            is MatchEvent.RedCard -> {
                newPlayer.hasRedCard = true
                newPlayer.notifications = "🟥 " + newPlayer.notifications
            }
            is MatchEvent.Foul -> newPlayer.notifications = "🛑 " + newPlayer.notifications
            is MatchEvent.Penalty -> newPlayer.notifications = "🎯 " + newPlayer.notifications
            is MatchEvent.Substitution -> {
                newPlayer.isSubstitute = true
                event.playerIn.isSubstitute = false
            }
        }

        val team = if (match.homeTeam.id == (event as? MatchEvent.Goal)?.teamId || match.homeTeam.players.any { it.id == newPlayer.id }) match.homeTeam else match.awayTeam
        val updatedPlayers = team.players.map { if (it.id == newPlayer.id) newPlayer else it }
        if (team.id == match.homeTeam.id) {
            match.homeTeam.players.clear()
            match.homeTeam.players.addAll(updatedPlayers)
        } else {
            match.awayTeam.players.clear()
            match.awayTeam.players.addAll(updatedPlayers)
        }

        val updatedEvent = when (event) {
            is MatchEvent.Goal -> event.copy(player = newPlayer)
            is MatchEvent.YellowCard -> event.copy(player = newPlayer)
            is MatchEvent.RedCard -> event.copy(player = newPlayer)
            is MatchEvent.Foul -> event.copy(player = newPlayer)
            is MatchEvent.Penalty -> event.copy(player = newPlayer)
            is MatchEvent.Substitution -> event.copy(playerOut = newPlayer)
        }

        match.events.add(updatedEvent)
        _currentMatch.update { it?.copy(events = it.events) }

        viewModelScope.launch {
            SupabaseRepository.saveMatchToCloud(match, _currentUser.value?.accessToken)
        }
    }

    fun finishMatch() {
        val match = _currentMatch.value ?: return
        match.isFinished = true
        _pastMatches.update { currentList -> currentList + match }
        
        viewModelScope.launch {
            SupabaseRepository.saveMatchToCloud(match, _currentUser.value?.accessToken)
        }
    }

    fun updateTeam(teamId: String, newName: String, newColor: Long, newFormation: String, newLogo: String = "🛡️") {
        val match = _currentMatch.value ?: return
        if (match.homeTeam.id == teamId) {
            match.homeTeam.name = newName
            match.homeTeam.color = newColor
            match.homeTeam.formation = newFormation
            match.homeTeam.logo = newLogo
        } else if (match.awayTeam.id == teamId) {
            match.awayTeam.name = newName
            match.awayTeam.color = newColor
            match.awayTeam.formation = newFormation
            match.awayTeam.logo = newLogo
        }
        _currentMatch.update { it?.copy() }
    }

    fun updatePlayer(player: Player, newName: String, newNumber: Int) {
        val match = _currentMatch.value ?: return
        
        val team = if (match.homeTeam.players.any { it.id == player.id }) match.homeTeam else match.awayTeam
        val updatedPlayers = team.players.map { 
            if (it.id == player.id) it.copy(name = newName, number = newNumber) else it 
        }
        
        if (team.id == match.homeTeam.id) {
            match.homeTeam.players.clear()
            match.homeTeam.players.addAll(updatedPlayers)
        } else {
            match.awayTeam.players.clear()
            match.awayTeam.players.addAll(updatedPlayers)
        }
        
        _currentMatch.update { it?.copy() }
    }
}
