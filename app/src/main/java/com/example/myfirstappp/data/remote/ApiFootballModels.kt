package com.example.myfirstappp.data.remote

import kotlinx.serialization.Serializable

@Serializable
data class ApiSearchTeamResponse(
    val response: List<ApiTeamItem> = emptyList()
)

@Serializable
data class ApiTeamItem(
    val team: ApiTeamData
)

@Serializable
data class ApiTeamData(
    val id: Int,
    val name: String,
    val logo: String? = null,
    val country: String? = null
)

@Serializable
data class ApiSquadResponse(
    val response: List<ApiSquadData> = emptyList()
)

@Serializable
data class ApiSquadData(
    val team: ApiTeamData,
    val players: List<ApiSquadPlayer> = emptyList()
)

@Serializable
data class ApiSquadPlayer(
    val id: Int,
    val name: String,
    val number: Int? = null,
    val position: String? = null
)
