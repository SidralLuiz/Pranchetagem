package com.example.myfirstappp.ui.screens

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ExitToApp
import androidx.compose.material.icons.filled.AccountCircle
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Sports
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.myfirstappp.data.Match
import com.example.myfirstappp.data.Sport
import com.example.myfirstappp.data.remote.ApiFootballRepository
import com.example.myfirstappp.data.remote.ApiTeamData
import com.example.myfirstappp.util.LineupParser
import com.example.myfirstappp.viewmodel.MatchViewModel
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.*

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomeScreen(
    viewModel: MatchViewModel,
    onNavigateToNewMatch: () -> Unit,
    onNavigateToMatchSummary: (String) -> Unit,
    onNavigateToAuth: () -> Unit,
    onNavigateToTacticalBoard: () -> Unit
) {
    val context = LocalContext.current
    LaunchedEffect(Unit) {
        viewModel.initSession(context)
    }

    val pastMatches by viewModel.pastMatches.collectAsState()
    val currentUser by viewModel.currentUser.collectAsState()
    var showNewMatchDialog by remember { mutableStateOf(false) }
    var showApiFootballDialog by remember { mutableStateOf(false) }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Partidas", fontWeight = FontWeight.Bold) },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = MaterialTheme.colorScheme.background,
                    titleContentColor = MaterialTheme.colorScheme.onBackground
                ),
                actions = {
                    if (currentUser != null) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.padding(end = 8.dp)
                        ) {
                            Icon(
                                Icons.Default.Person,
                                contentDescription = "Usuário",
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(20.dp)
                            )
                            Spacer(modifier = Modifier.width(4.dp))
                            Text(
                                text = currentUser?.email ?: "",
                                style = MaterialTheme.typography.bodySmall,
                                fontWeight = FontWeight.SemiBold,
                                color = MaterialTheme.colorScheme.primary
                            )
                        }
                        IconButton(onClick = { viewModel.logout() }) {
                            Icon(Icons.AutoMirrored.Filled.ExitToApp, contentDescription = "Sair")
                        }
                    } else {
                        TextButton(onClick = onNavigateToAuth) {
                            Text("Entrar", fontWeight = FontWeight.Bold)
                        }
                    }
                }
            )
        },
        bottomBar = {
            NavigationBar {
                NavigationBarItem(
                    selected = true,
                    onClick = { /* Já na aba Partidas */ },
                    icon = { Icon(Icons.Default.Sports, contentDescription = "Partidas") },
                    label = { Text("Partidas") }
                )
                NavigationBarItem(
                    selected = false,
                    onClick = onNavigateToTacticalBoard,
                    icon = { Icon(Icons.Default.Edit, contentDescription = "Lousa Tática") },
                    label = { Text("Lousa Tática") }
                )
                NavigationBarItem(
                    selected = false,
                    onClick = onNavigateToAuth,
                    icon = { Icon(Icons.Default.AccountCircle, contentDescription = "Perfil / Login") },
                    label = { Text(if (currentUser != null) "Perfil" else "Entrar") }
                )
            }
        },
        floatingActionButton = {
            FloatingActionButton(
                onClick = { showNewMatchDialog = true },
                containerColor = MaterialTheme.colorScheme.primary,
                contentColor = MaterialTheme.colorScheme.onPrimary
            ) {
                Icon(Icons.Filled.Add, contentDescription = "Nova Partida")
            }
        }
    ) { paddingValues ->
        if (pastMatches.isEmpty()) {
            Box(modifier = Modifier.fillMaxSize().padding(paddingValues), contentAlignment = Alignment.Center) {
                Text(
                    text = "Nenhuma partida registrada.",
                    style = MaterialTheme.typography.bodyLarge,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        } else {
            LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(paddingValues)
                    .padding(horizontal = 16.dp),
                contentPadding = PaddingValues(vertical = 16.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                items(pastMatches) { match ->
                    MatchHistoryCard(match = match, onClick = { onNavigateToMatchSummary(match.id) })
                }
            }
        }
    }

    if (showNewMatchDialog) {
        var selectedSport by remember { mutableStateOf(Sport.FOOTBALL) }
        var rawTextHome by remember { mutableStateOf("") }
        var rawTextAway by remember { mutableStateOf("") }
        var activeTab by remember { mutableStateOf(0) } // 0 = Config, 1 = Casa, 2 = Visitante

        val coroutineScope = rememberCoroutineScope()
        var importingForHome by remember { mutableStateOf(true) }

        val filePickerLauncher = rememberLauncherForActivityResult(
            contract = ActivityResultContracts.GetContent()
        ) { uri ->
            if (uri != null) {
                coroutineScope.launch {
                    try {
                        val (extractedText, _) = LineupParser.parseUri(context, uri)
                        if (extractedText.isNotBlank()) {
                            if (importingForHome) {
                                rawTextHome = extractedText
                                activeTab = 1
                            } else {
                                rawTextAway = extractedText
                                activeTab = 2
                            }
                        } else {
                            android.widget.Toast.makeText(
                                context,
                                "Não foi possível extrair texto do arquivo. Você pode colar manualmente na aba.",
                                android.widget.Toast.LENGTH_LONG
                            ).show()
                        }
                    } catch (e: Throwable) {
                        e.printStackTrace()
                        android.widget.Toast.makeText(
                            context,
                            "Erro ao processar arquivo: ${e.localizedMessage}",
                            android.widget.Toast.LENGTH_LONG
                        ).show()
                    }
                }
            }
        }

        val parsedHomePlayers = remember(rawTextHome) { LineupParser.parseTextToPlayers(rawTextHome) }
        val parsedAwayPlayers = remember(rawTextAway) { LineupParser.parseTextToPlayers(rawTextAway) }

        AlertDialog(
            onDismissRequest = { showNewMatchDialog = false },
            title = { Text("Configurar Nova Partida") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    TabRow(selectedTabIndex = activeTab) {
                        Tab(selected = activeTab == 0, onClick = { activeTab = 0 }) {
                            Text("Esporte", modifier = Modifier.padding(8.dp), fontWeight = FontWeight.Bold)
                        }
                        Tab(selected = activeTab == 1, onClick = { activeTab = 1 }) {
                            Text("Time Casa (${parsedHomePlayers.size})", modifier = Modifier.padding(8.dp))
                        }
                        Tab(selected = activeTab == 2, onClick = { activeTab = 2 }) {
                            Text("Visitante (${parsedAwayPlayers.size})", modifier = Modifier.padding(8.dp))
                        }
                    }

                    Spacer(modifier = Modifier.height(4.dp))

                    if (activeTab == 0) {
                        Text("Selecione o Esporte:", fontWeight = FontWeight.Bold)
                        val sportsList = listOf(
                            Sport.FOOTBALL to "⚽ Futebol (11x11)",
                            Sport.FUTSAL to "🟦 Futsal (5x5)",
                            Sport.BASKETBALL to "🏀 Basquete (5x5)"
                        )

                        sportsList.forEach { (sport, label) ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable { selectedSport = sport }
                                    .padding(vertical = 4.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                RadioButton(
                                    selected = selectedSport == sport,
                                    onClick = { selectedSport = sport }
                                )
                                Spacer(modifier = Modifier.width(8.dp))
                                Text(label, style = MaterialTheme.typography.bodyLarge)
                            }
                        }

                        HorizontalDivider(modifier = Modifier.padding(vertical = 4.dp))
                        Text("Importar Elenco / Escalação:", fontWeight = FontWeight.Bold)

                        Button(
                            onClick = { showApiFootballDialog = true },
                            modifier = Modifier.fillMaxWidth(),
                            colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.tertiary)
                        ) {
                            Icon(Icons.Default.Search, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(modifier = Modifier.width(6.dp))
                            Text("🌐 Buscar na API-Football")
                        }

                        OutlinedButton(
                            onClick = {
                                importingForHome = true
                                filePickerLauncher.launch("*/*")
                            },
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(if (parsedHomePlayers.isNotEmpty()) "✅ Casa: ${parsedHomePlayers.size} lidos" else "📄 Ler Foto/PDF Time Casa")
                        }

                        OutlinedButton(
                            onClick = {
                                importingForHome = false
                                filePickerLauncher.launch("*/*")
                            },
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(if (parsedAwayPlayers.isNotEmpty()) "✅ Visitante: ${parsedAwayPlayers.size} lidos" else "📄 Ler Foto/PDF Time Visitante")
                        }
                    } else if (activeTab == 1) {
                        Text("Texto Lido / Cole a Escalação da Casa:", fontWeight = FontWeight.Bold)
                        OutlinedTextField(
                            value = rawTextHome,
                            onValueChange = { rawTextHome = it },
                            placeholder = { Text("Exemplo:\n1 - Alisson (Goleiro)\n10 - Neymar\n4 - Marquinhos") },
                            modifier = Modifier.fillMaxWidth().height(150.dp)
                        )
                        Text("Preview dos Jogadores Reconhecidos (${parsedHomePlayers.size}):", style = MaterialTheme.typography.labelSmall)
                        LazyColumn(modifier = Modifier.height(100.dp)) {
                            items(parsedHomePlayers) { p ->
                                Text("${p.number} - ${p.name}", style = MaterialTheme.typography.bodySmall)
                            }
                        }
                    } else {
                        Text("Texto Lido / Cole a Escalação do Visitante:", fontWeight = FontWeight.Bold)
                        OutlinedTextField(
                            value = rawTextAway,
                            onValueChange = { rawTextAway = it },
                            placeholder = { Text("Exemplo:\n1 - Ederson (Goleiro)\n9 - Richarlison") },
                            modifier = Modifier.fillMaxWidth().height(150.dp)
                        )
                        Text("Preview dos Jogadores Reconhecidos (${parsedAwayPlayers.size}):", style = MaterialTheme.typography.labelSmall)
                        LazyColumn(modifier = Modifier.height(100.dp)) {
                            items(parsedAwayPlayers) { p ->
                                Text("${p.number} - ${p.name}", style = MaterialTheme.typography.bodySmall)
                            }
                        }
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        viewModel.startNewMatch(selectedSport)
                        
                        if (parsedHomePlayers.isNotEmpty()) {
                            viewModel.currentMatch.value?.homeTeam?.players?.let { list ->
                                list.clear()
                                list.addAll(parsedHomePlayers)
                            }
                        }
                        if (parsedAwayPlayers.isNotEmpty()) {
                            viewModel.currentMatch.value?.awayTeam?.players?.let { list ->
                                list.clear()
                                list.addAll(parsedAwayPlayers)
                            }
                        }

                        showNewMatchDialog = false
                        onNavigateToNewMatch()
                    }
                ) {
                    Text("Iniciar Partida")
                }
            },
            dismissButton = {
                TextButton(onClick = { showNewMatchDialog = false }) {
                    Text("Cancelar")
                }
            }
        )

        // Modal para Busca na API-Football
        if (showApiFootballDialog) {
            var apiKey by remember { mutableStateOf("") }
            var searchQuery by remember { mutableStateOf("") }
            var searchResults by remember { mutableStateOf<List<ApiTeamData>>(emptyList()) }
            var isLoadingSearch by remember { mutableStateOf(false) }
            var searchError by remember { mutableStateOf<String?>(null) }
            var targetTeamHome by remember { mutableStateOf(true) }

            val scope = rememberCoroutineScope()

            AlertDialog(
                onDismissRequest = { showApiFootballDialog = false },
                title = { Text("🌐 API-Football - Elencos Oficiais") },
                text = {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        OutlinedTextField(
                            value = apiKey,
                            onValueChange = { apiKey = it },
                            label = { Text("Sua Chave API-Football (x-apisports-key)") },
                            placeholder = { Text("Ex: 123456789abcdef...") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )

                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text("Importar para:", fontWeight = FontWeight.Bold)
                            FilterChip(
                                selected = targetTeamHome,
                                onClick = { targetTeamHome = true },
                                label = { Text("Time Casa") }
                            )
                            FilterChip(
                                selected = !targetTeamHome,
                                onClick = { targetTeamHome = false },
                                label = { Text("Visitante") }
                            )
                        }

                        Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                            OutlinedTextField(
                                value = searchQuery,
                                onValueChange = { searchQuery = it },
                                label = { Text("Nome do Time") },
                                placeholder = { Text("Ex: Flamengo, Real Madrid") },
                                singleLine = true,
                                modifier = Modifier.weight(1f)
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Button(
                                onClick = {
                                    if (apiKey.isBlank()) {
                                        searchError = "Insira sua chave de API do API-Football."
                                        return@Button
                                    }
                                    if (searchQuery.trim().length < 3) {
                                        searchError = "Digite ao menos 3 letras para pesquisar."
                                        return@Button
                                    }

                                    isLoadingSearch = true
                                    searchError = null

                                    scope.launch {
                                        val result = ApiFootballRepository.searchTeams(searchQuery, apiKey)
                                        result.fold(
                                            onSuccess = { teams ->
                                                isLoadingSearch = false
                                                searchResults = teams
                                                if (teams.isEmpty()) {
                                                    searchError = "Nenhum time encontrado com esse nome."
                                                }
                                            },
                                            onFailure = { err ->
                                                isLoadingSearch = false
                                                searchError = err.localizedMessage ?: "Erro na conexão."
                                            }
                                        )
                                    }
                                }
                            ) {
                                Icon(Icons.Default.Search, contentDescription = "Buscar")
                            }
                        }

                        if (isLoadingSearch) {
                            CircularProgressIndicator(modifier = Modifier.align(Alignment.CenterHorizontally))
                        }

                        if (searchError != null) {
                            Text(text = searchError!!, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                        }

                        if (searchResults.isNotEmpty()) {
                            Text("Selecione um clube dos resultados:", fontWeight = FontWeight.Bold, style = MaterialTheme.typography.labelMedium)
                            LazyColumn(modifier = Modifier.height(150.dp)) {
                                items(searchResults) { team ->
                                    Card(
                                        onClick = {
                                            isLoadingSearch = true
                                            scope.launch {
                                                val squadResult = ApiFootballRepository.fetchTeamSquad(team.id, apiKey)
                                                squadResult.fold(
                                                    onSuccess = { players ->
                                                        isLoadingSearch = false
                                                        val formattedText = players.joinToString("\n") { p ->
                                                            "${p.number} - ${p.name}"
                                                        }
                                                        if (targetTeamHome) {
                                                            rawTextHome = formattedText
                                                            activeTab = 1
                                                        } else {
                                                            rawTextAway = formattedText
                                                            activeTab = 2
                                                        }
                                                        showApiFootballDialog = false
                                                    },
                                                    onFailure = { err ->
                                                        isLoadingSearch = false
                                                        searchError = err.localizedMessage ?: "Erro ao buscar elenco."
                                                    }
                                                )
                                            }
                                        },
                                        modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
                                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)
                                    ) {
                                        Row(modifier = Modifier.padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
                                            Text("⚽", fontSize = 18.sp)
                                            Spacer(modifier = Modifier.width(8.dp))
                                            Column {
                                                Text(team.name, fontWeight = FontWeight.Bold)
                                                if (team.country != null) {
                                                    Text(team.country, style = MaterialTheme.typography.labelSmall)
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                },
                confirmButton = {
                    TextButton(onClick = { showApiFootballDialog = false }) {
                        Text("Fechar")
                    }
                }
            )
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MatchHistoryCard(match: Match, onClick: () -> Unit) {
    val formatter = SimpleDateFormat("dd/MM/yyyy HH:mm", Locale.getDefault())
    val dateString = formatter.format(Date(match.date))

    Card(
        onClick = onClick,
        shape = MaterialTheme.shapes.large,
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(20.dp)) {
            Text(text = dateString, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Spacer(modifier = Modifier.height(8.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(text = match.homeTeam.name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                Text(text = "${match.homeScore} x ${match.awayScore}", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                Text(text = match.awayTeam.name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f), textAlign = androidx.compose.ui.text.style.TextAlign.End)
            }
        }
    }
}
