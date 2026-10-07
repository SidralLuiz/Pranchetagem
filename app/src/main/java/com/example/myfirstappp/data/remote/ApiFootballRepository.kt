package com.example.myfirstappp.data.remote

import com.example.myfirstappp.data.Player
import io.ktor.client.request.*
import io.ktor.client.statement.*
import io.ktor.http.*
import kotlinx.serialization.json.Json

object ApiFootballRepository {

    private const val BASE_URL = "https://v3.football.api-sports.io"

    private val json = Json {
        ignoreUnknownKeys = true
        isLenient = true
    }

    suspend fun searchTeams(query: String, apiKey: String): Result<List<ApiTeamData>> {
        if (query.trim().length < 3) return Result.success(emptyList())
        return try {
            val response = SupabaseClient.httpClient.get("$BASE_URL/teams") {
                header("x-apisports-key", apiKey.trim())
                parameter("search", query.trim())
            }
            if (response.status.isSuccess()) {
                val bodyText = response.bodyAsText()
                val parsed = json.decodeFromString<ApiSearchTeamResponse>(bodyText)
                Result.success(parsed.response.map { it.team })
            } else {
                Result.failure(Exception("Erro na busca: ${response.status.value}"))
            }
        } catch (e: Throwable) {
            e.printStackTrace()
            Result.failure(e)
        }
    }

    suspend fun fetchTeamSquad(teamId: Int, apiKey: String, startersCount: Int = 11): Result<List<Player>> {
        return try {
            val response = SupabaseClient.httpClient.get("$BASE_URL/players/squads") {
                header("x-apisports-key", apiKey.trim())
                parameter("team", teamId)
            }
            if (response.status.isSuccess()) {
                val bodyText = response.bodyAsText()
                val parsed = json.decodeFromString<ApiSquadResponse>(bodyText)
                val squadPlayers = parsed.response.firstOrNull()?.players ?: emptyList()
                val mappedPlayers = mapToPlayers(squadPlayers, startersCount)
                Result.success(mappedPlayers)
            } else {
                Result.failure(Exception("Erro ao buscar elenco: ${response.status.value}"))
            }
        } catch (e: Throwable) {
            e.printStackTrace()
            Result.failure(e)
        }
    }

    private fun mapToPlayers(apiPlayers: List<ApiSquadPlayer>, startersCount: Int): List<Player> {
        if (apiPlayers.isEmpty()) return emptyList()

        var autoNum = 1
        val gkIndex = apiPlayers.indexOfFirst {
            it.position?.contains("Goalkeeper", ignoreCase = true) == true || it.number == 1
        }

        val sortedList = if (gkIndex > 0) {
            val mutable = apiPlayers.toMutableList()
            val gk = mutable.removeAt(gkIndex)
            mutable.add(0, gk)
            mutable
        } else {
            apiPlayers
        }

        return sortedList.mapIndexed { index, apiP ->
            val num = apiP.number ?: (if (index == 0) 1 else ++autoNum)
            Player(
                name = apiP.name.trim().split(" ").joinToString(" ") { word -> word.lowercase().replaceFirstChar { it.uppercase() } },
                number = num,
                isSubstitute = index >= startersCount
            )
        }
    }
}
