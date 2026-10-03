package com.example.myfirstappp.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.myfirstappp.data.Match
import com.example.myfirstappp.data.MatchEvent
import com.example.myfirstappp.viewmodel.MatchViewModel

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SummaryScreen(
    matchId: String,
    viewModel: MatchViewModel,
    onNavigateBack: () -> Unit
) {
    val pastMatches by viewModel.pastMatches.collectAsState()
    val currentMatch by viewModel.currentMatch.collectAsState()
    val match = pastMatches.find { it.id == matchId } ?: currentMatch

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Resumo da Partida", fontWeight = FontWeight.Bold) },
                navigationIcon = {
                    IconButton(onClick = onNavigateBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Voltar", tint = MaterialTheme.colorScheme.primary)
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = MaterialTheme.colorScheme.background,
                    titleContentColor = MaterialTheme.colorScheme.onBackground
                )
            )
        }
    ) { paddingValues ->
        if (match == null) {
            Box(modifier = Modifier.fillMaxSize().padding(paddingValues), contentAlignment = Alignment.Center) {
                Text("Partida não encontrada")
            }
            return@Scaffold
        }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues)
        ) {
            CompactScoreBoard(match, onTeamClick = {}) // Reutilizando de MatchScreen

            Text(
                "Linha do Tempo",
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold,
                modifier = Modifier.padding(16.dp)
            )

            if (match.events.isEmpty()) {
                Box(modifier = Modifier.fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) {
                    Text("Nenhum evento registrado nesta partida.")
                }
            } else {
                LazyColumn(
                    contentPadding = PaddingValues(16.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    items(match.events.sortedByDescending { it.timestamp }) { event ->
                        EventItemCard(event)
                    }
                }
            }
        }
    }
}

@Composable
fun EventItemCard(event: MatchEvent) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = MaterialTheme.shapes.small,
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(16.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            val (icon, description) = when (event) {
                is MatchEvent.Goal -> "⚽" to "Gol de ${event.player.name}"
                is MatchEvent.YellowCard -> "🟨" to "Cartão Amarelo para ${event.player.name}"
                is MatchEvent.RedCard -> "🟥" to "Cartão Vermelho para ${event.player.name}"
                is MatchEvent.Foul -> "🛑" to "Falta cometida por ${event.player.name}"
                is MatchEvent.Penalty -> "🎯" to "Pênalti cometido por ${event.player.name}"
                is MatchEvent.Substitution -> "🔄" to "Substituição: ${event.playerIn.name} entra no lugar de ${event.playerOut.name}"
            }

            Text(text = icon, style = MaterialTheme.typography.headlineSmall)
            Spacer(modifier = Modifier.width(16.dp))
            Text(text = description, style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.Medium)
        }
    }
}
