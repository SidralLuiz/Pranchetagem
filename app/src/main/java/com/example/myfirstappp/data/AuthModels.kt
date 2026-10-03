package com.example.myfirstappp.data

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class AuthRequest(
    val email: String,
    val password: String
)

@Serializable
data class SupabaseUser(
    val id: String,
    val email: String? = null
)

@Serializable
data class AuthResponse(
    @SerialName("access_token") val accessToken: String? = null,
    @SerialName("refresh_token") val refreshToken: String? = null,
    val user: SupabaseUser? = null,
    @SerialName("error_description") val errorDescription: String? = null,
    val msg: String? = null,
    val error: String? = null
)

data class UserSession(
    val userId: String,
    val email: String,
    val accessToken: String,
    val refreshToken: String = ""
)
