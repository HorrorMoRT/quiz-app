// Глобальные переменные
let currentQuiz = null;
let currentQuestionIndex = 0;
let quizTimer = null;
let participants = new Map();
let participantAnswers = new Map();
let quizState = 'waiting'; // waiting, active, finished

// Инициализация приложения
document.addEventListener('DOMContentLoaded', function() {
    loadSavedQuizzes();
    initializeWebSocket();
});

// Управление экранами
function showScreen(screenId) {
    // Скрыть все экраны
    document.querySelectorAll('.screen').forEach(screen => {
        screen.classList.remove('active');
    });
    
    // Показать выбранный экран
    document.getElementById(screenId).classList.add('active');
    
    // Специальная логика для разных экранов
    if (screenId === 'host-screen') {
        loadQuizSelector();
    } else if (screenId === 'participant-screen') {
        resetParticipantScreen();
    } else if (screenId === 'quiz-manager') {
        loadQuizList();
    }
}

// ========== ПАНЕЛЬ ВЕДУЩЕГО ==========

function loadQuizSelector() {
    const select = document.getElementById('quiz-select');
    select.innerHTML = '<option value="">Выберите викторину...</option>';
    
    const savedQuizzes = getSavedQuizzes();
    savedQuizzes.forEach((quiz, index) => {
        const option = document.createElement('option');
        option.value = index;
        option.textContent = quiz.title;
        select.appendChild(option);
    });
}

function loadQuiz() {
    const select = document.getElementById('quiz-select');
    const quizIndex = select.value;
    
    if (quizIndex === '') {
        document.getElementById('start-btn').disabled = true;
        return;
    }
    
    const savedQuizzes = getSavedQuizzes();
    currentQuiz = savedQuizzes[quizIndex];
    document.getElementById('start-btn').disabled = false;
}

function startQuiz() {
    if (!currentQuiz) return;
    
    quizState = 'active';
    currentQuestionIndex = 0;
    participants.clear();
    participantAnswers.clear();
    
    document.getElementById('quiz-controls').style.display = 'none';
    document.getElementById('quiz-display').style.display = 'block';
    
    showQuestion();
    startQuestionTimer();
    
    // Уведомить участников о начале викторины
    broadcastToParticipants({
        type: 'quiz_started',
        quiz: currentQuiz
    });
}

function showQuestion() {
    if (!currentQuiz || currentQuestionIndex >= currentQuiz.questions.length) {
        endQuiz();
        return;
    }
    
    const question = currentQuiz.questions[currentQuestionIndex];
    const questionNumber = currentQuestionIndex + 1;
    const totalQuestions = currentQuiz.questions.length;
    
    // Обновить интерфейс ведущего
    document.getElementById('question-number').textContent = `Вопрос ${questionNumber} из ${totalQuestions}`;
    document.getElementById('question-text').textContent = question.text;
    
    const answersContainer = document.getElementById('answers');
    answersContainer.innerHTML = '';
    
    question.answers.forEach((answer, index) => {
        const button = document.createElement('button');
        button.className = 'answer-btn';
        button.setAttribute('data-answer', String.fromCharCode(65 + index));
        button.textContent = `${String.fromCharCode(65 + index)}) ${answer}`;
        answersContainer.appendChild(button);
    });
    
    // Обновить кнопки навигации
    document.getElementById('prev-btn').disabled = currentQuestionIndex === 0;
    document.getElementById('next-btn').disabled = currentQuestionIndex === currentQuiz.questions.length - 1;
    
    // Уведомить участников о новом вопросе
    broadcastToParticipants({
        type: 'new_question',
        question: question,
        questionNumber: questionNumber,
        totalQuestions: totalQuestions
    });
}

function startQuestionTimer() {
    let timeLeft = 30; // 30 секунд на вопрос
    const timerElement = document.getElementById('timer');
    const participantTimerElement = document.getElementById('participant-timer');
    
    timerElement.textContent = timeLeft;
    if (participantTimerElement) {
        participantTimerElement.textContent = timeLeft;
    }
    
    // Обновить стили таймера
    timerElement.className = 'timer';
    if (participantTimerElement) {
        participantTimerElement.className = 'timer';
    }
    
    quizTimer = setInterval(() => {
        timeLeft--;
        timerElement.textContent = timeLeft;
        if (participantTimerElement) {
            participantTimerElement.textContent = timeLeft;
        }
        
        // Изменить цвет таймера при приближении к концу
        if (timeLeft <= 10) {
            timerElement.className = 'timer danger';
            if (participantTimerElement) {
                participantTimerElement.className = 'timer danger';
            }
        } else if (timeLeft <= 20) {
            timerElement.className = 'timer warning';
            if (participantTimerElement) {
                participantTimerElement.className = 'timer warning';
            }
        }
        
        if (timeLeft <= 0) {
            clearInterval(quizTimer);
            nextQuestion();
        }
    }, 1000);
}

function nextQuestion() {
    if (quizTimer) {
        clearInterval(quizTimer);
    }
    
    currentQuestionIndex++;
    if (currentQuestionIndex < currentQuiz.questions.length) {
        showQuestion();
        startQuestionTimer();
    } else {
        endQuiz();
    }
}

function previousQuestion() {
    if (currentQuestionIndex > 0) {
        if (quizTimer) {
            clearInterval(quizTimer);
        }
        currentQuestionIndex--;
        showQuestion();
        startQuestionTimer();
    }
}

function endQuiz() {
    if (quizTimer) {
        clearInterval(quizTimer);
    }
    
    quizState = 'finished';
    document.getElementById('quiz-display').style.display = 'none';
    document.getElementById('results-display').style.display = 'block';
    
    calculateResults();
    
    // Уведомить участников о завершении
    broadcastToParticipants({
        type: 'quiz_ended'
    });
}

function calculateResults() {
    const results = [];
    
    participants.forEach((participant, id) => {
        const answers = participantAnswers.get(id) || [];
        let correctAnswers = 0;
        let totalTime = 0;
        
        answers.forEach((answer, questionIndex) => {
            if (answer.answer === currentQuiz.questions[questionIndex].correctAnswer) {
                correctAnswers++;
            }
            totalTime += answer.timeSpent || 0;
        });
        
        results.push({
            id: id,
            name: participant.name,
            phone: participant.phone,
            correctAnswers: correctAnswers,
            totalQuestions: currentQuiz.questions.length,
            totalTime: totalTime,
            accuracy: (correctAnswers / currentQuiz.questions.length) * 100
        });
    });
    
    // Сортировка: сначала по количеству правильных ответов, потом по времени
    results.sort((a, b) => {
        if (a.correctAnswers !== b.correctAnswers) {
            return b.correctAnswers - a.correctAnswers;
        }
        return a.totalTime - b.totalTime;
    });
    
    displayResults(results);
}

function displayResults(results) {
    const resultsList = document.getElementById('results-list');
    resultsList.innerHTML = '';
    
    results.forEach((result, index) => {
        const resultItem = document.createElement('div');
        resultItem.className = 'result-item';
        if (index < 3) {
            resultItem.classList.add('winner');
        }
        
        resultItem.innerHTML = `
            <div class="rank">${index + 1}</div>
            <div class="participant-info">
                <div class="participant-name">${result.name}</div>
                <div class="participant-stats">${result.phone} • ${result.totalTime}с</div>
            </div>
            <div class="score">${result.correctAnswers}/${result.totalQuestions}</div>
        `;
        
        resultsList.appendChild(resultItem);
    });
}

function resetQuiz() {
    quizState = 'waiting';
    currentQuestionIndex = 0;
    participants.clear();
    participantAnswers.clear();
    
    document.getElementById('quiz-display').style.display = 'none';
    document.getElementById('results-display').style.display = 'none';
    document.getElementById('quiz-controls').style.display = 'block';
    
    loadQuizSelector();
}

// ========== ЭКРАН УЧАСТНИКА ==========

function resetParticipantScreen() {
    document.getElementById('participant-registration').style.display = 'block';
    document.getElementById('participant-quiz').style.display = 'none';
    document.getElementById('participant-name').value = '';
    document.getElementById('participant-phone').value = '';
}

function registerParticipant(event) {
    event.preventDefault();
    
    const name = document.getElementById('participant-name').value.trim();
    const phone = document.getElementById('participant-phone').value.trim();
    
    if (!name || !phone) {
        alert('Пожалуйста, заполните все поля');
        return;
    }
    
    const participantId = generateId();
    const participant = { id: participantId, name, phone };
    
    participants.set(participantId, participant);
    
    // Показать интерфейс участника
    document.getElementById('participant-registration').style.display = 'none';
    document.getElementById('participant-quiz').style.display = 'block';
    document.getElementById('participant-display-name').textContent = name;
    document.getElementById('connection-status').textContent = 'Подключен';
    
    // Уведомить ведущего о новом участнике
    broadcastToHost({
        type: 'participant_joined',
        participant: participant
    });
}

function selectAnswer(answer) {
    if (quizState !== 'active') return;
    
    const participantId = Array.from(participants.keys())[0]; // Упрощенная логика для демо
    const questionIndex = currentQuestionIndex;
    const timeSpent = 30 - parseInt(document.getElementById('participant-timer').textContent);
    
    const answerData = {
        participantId: participantId,
        questionIndex: questionIndex,
        answer: answer,
        timeSpent: timeSpent,
        timestamp: Date.now()
    };
    
    if (!participantAnswers.has(participantId)) {
        participantAnswers.set(participantId, []);
    }
    
    participantAnswers.get(participantId)[questionIndex] = answerData;
    
    // Визуальная обратная связь
    document.querySelectorAll('.answer-btn').forEach(btn => {
        btn.classList.remove('selected');
    });
    document.querySelector(`[data-answer="${answer}"]`).classList.add('selected');
    
    // Уведомить ведущего об ответе
    broadcastToHost({
        type: 'answer_received',
        answer: answerData
    });
}

// ========== УПРАВЛЕНИЕ ВИКТОРИНАМИ ==========

function loadQuizList() {
    const container = document.getElementById('quiz-list-container');
    container.innerHTML = '';
    
    const savedQuizzes = getSavedQuizzes();
    
    if (savedQuizzes.length === 0) {
        container.innerHTML = '<p style="text-align: center; color: #6b7280; padding: 20px;">Нет сохраненных викторин</p>';
        return;
    }
    
    savedQuizzes.forEach((quiz, index) => {
        const quizItem = document.createElement('div');
        quizItem.className = 'quiz-item';
        quizItem.innerHTML = `
            <div class="quiz-item-name">${quiz.title}</div>
            <div class="quiz-item-actions">
                <button class="btn btn-outline" onclick="editQuiz(${index})">Редактировать</button>
                <button class="btn btn-danger" onclick="deleteQuiz(${index})">Удалить</button>
            </div>
        `;
        container.appendChild(quizItem);
    });
}

function showQuizEditor() {
    document.getElementById('quiz-list').style.display = 'none';
    document.getElementById('quiz-editor').style.display = 'block';
    
    // Сбросить форму
    document.getElementById('quiz-title').value = '';
    document.getElementById('questions-container').innerHTML = '';
    
    // Добавить первый вопрос
    addQuestion();
}

function addQuestion() {
    const container = document.getElementById('questions-container');
    const questionIndex = container.children.length;
    
    const questionDiv = document.createElement('div');
    questionDiv.className = 'question-editor';
    questionDiv.innerHTML = `
        <div class="question-editor-header">
            <div class="question-editor-title">Вопрос ${questionIndex + 1}</div>
            <div class="question-editor-actions">
                <button type="button" class="btn btn-outline" onclick="removeQuestion(this)">Удалить</button>
            </div>
        </div>
        <textarea placeholder="Введите текст вопроса..." required></textarea>
        <div class="answer-editor">
            <input type="text" placeholder="Вариант A" required>
            <input type="text" placeholder="Вариант B" required>
            <input type="text" placeholder="Вариант C" required>
            <input type="text" placeholder="Вариант D" required>
        </div>
        <div class="correct-answer">
            <label>Правильный ответ:</label>
            <select required>
                <option value="">Выберите правильный ответ</option>
                <option value="A">A</option>
                <option value="B">B</option>
                <option value="C">C</option>
                <option value="D">D</option>
            </select>
        </div>
    `;
    
    container.appendChild(questionDiv);
}

function removeQuestion(button) {
    const questionDiv = button.closest('.question-editor');
    questionDiv.remove();
    
    // Обновить номера вопросов
    updateQuestionNumbers();
}

function updateQuestionNumbers() {
    const questions = document.querySelectorAll('.question-editor');
    questions.forEach((question, index) => {
        question.querySelector('.question-editor-title').textContent = `Вопрос ${index + 1}`;
    });
}

function saveQuiz(event) {
    event.preventDefault();
    
    const title = document.getElementById('quiz-title').value.trim();
    if (!title) {
        alert('Введите название викторины');
        return;
    }
    
    const questions = [];
    const questionElements = document.querySelectorAll('.question-editor');
    
    if (questionElements.length === 0) {
        alert('Добавьте хотя бы один вопрос');
        return;
    }
    
    questionElements.forEach(questionEl => {
        const textarea = questionEl.querySelector('textarea');
        const inputs = questionEl.querySelectorAll('.answer-editor input');
        const select = questionEl.querySelector('select');
        
        if (!textarea.value.trim() || !select.value) {
            alert('Заполните все поля вопроса');
            return;
        }
        
        const answers = Array.from(inputs).map(input => input.value.trim());
        if (answers.some(answer => !answer)) {
            alert('Заполните все варианты ответов');
            return;
        }
        
        questions.push({
            text: textarea.value.trim(),
            answers: answers,
            correctAnswer: select.value
        });
    });
    
    const quiz = {
        title: title,
        questions: questions,
        createdAt: new Date().toISOString()
    };
    
    saveQuizToStorage(quiz);
    loadQuizList();
    cancelEdit();
    
    alert('Викторина сохранена успешно!');
}

function editQuiz(index) {
    const savedQuizzes = getSavedQuizzes();
    const quiz = savedQuizzes[index];
    
    showQuizEditor();
    
    document.getElementById('quiz-title').value = quiz.title;
    document.getElementById('questions-container').innerHTML = '';
    
    quiz.questions.forEach((question, questionIndex) => {
        addQuestion();
        const questionEl = document.querySelectorAll('.question-editor')[questionIndex];
        questionEl.querySelector('textarea').value = question.text;
        
        const inputs = questionEl.querySelectorAll('.answer-editor input');
        question.answers.forEach((answer, answerIndex) => {
            if (inputs[answerIndex]) {
                inputs[answerIndex].value = answer;
            }
        });
        
        questionEl.querySelector('select').value = question.correctAnswer;
    });
}

function deleteQuiz(index) {
    if (confirm('Вы уверены, что хотите удалить эту викторину?')) {
        const savedQuizzes = getSavedQuizzes();
        savedQuizzes.splice(index, 1);
        localStorage.setItem('savedQuizzes', JSON.stringify(savedQuizzes));
        loadQuizList();
    }
}

function cancelEdit() {
    document.getElementById('quiz-list').style.display = 'block';
    document.getElementById('quiz-editor').style.display = 'none';
}

// ========== ЛОКАЛЬНОЕ ХРАНИЛИЩЕ ==========

function getSavedQuizzes() {
    const saved = localStorage.getItem('savedQuizzes');
    return saved ? JSON.parse(saved) : [];
}

function saveQuizToStorage(quiz) {
    const savedQuizzes = getSavedQuizzes();
    savedQuizzes.push(quiz);
    localStorage.setItem('savedQuizzes', JSON.stringify(savedQuizzes));
}

function loadSavedQuizzes() {
    // Загружаем сохраненные викторины при инициализации
    const savedQuizzes = getSavedQuizzes();
    if (savedQuizzes.length === 0) {
        // Создаем демо-викторину
        const demoQuiz = {
            title: "Демо-викторина",
            questions: [
                {
                    text: "Какая планета ближе всего к Солнцу?",
                    answers: ["Венера", "Меркурий", "Земля", "Марс"],
                    correctAnswer: "B"
                },
                {
                    text: "Сколько континентов на Земле?",
                    answers: ["5", "6", "7", "8"],
                    correctAnswer: "C"
                },
                {
                    text: "Какая самая длинная река в мире?",
                    answers: ["Амазонка", "Нил", "Миссисипи", "Янцзы"],
                    correctAnswer: "B"
                }
            ],
            createdAt: new Date().toISOString()
        };
        saveQuizToStorage(demoQuiz);
    }
}

// ========== WEBSOCKET (УПРОЩЕННАЯ ВЕРСИЯ) ==========

function initializeWebSocket() {
    // В реальном приложении здесь был бы WebSocket
    // Для демо используем localStorage для синхронизации
    setInterval(checkForUpdates, 1000);
}

function broadcastToParticipants(data) {
    // В реальном приложении отправляем через WebSocket
    localStorage.setItem('quizBroadcast', JSON.stringify({
        ...data,
        timestamp: Date.now()
    }));
}

function broadcastToHost(data) {
    // В реальном приложении отправляем через WebSocket
    localStorage.setItem('hostBroadcast', JSON.stringify({
        ...data,
        timestamp: Date.now()
    }));
}

function checkForUpdates() {
    // Проверяем обновления для участников
    const broadcast = localStorage.getItem('quizBroadcast');
    if (broadcast) {
        const data = JSON.parse(broadcast);
        if (data.timestamp > (window.lastBroadcastTime || 0)) {
            handleParticipantUpdate(data);
            window.lastBroadcastTime = data.timestamp;
        }
    }
    
    // Проверяем обновления для ведущего
    const hostBroadcast = localStorage.getItem('hostBroadcast');
    if (hostBroadcast) {
        const data = JSON.parse(hostBroadcast);
        if (data.timestamp > (window.lastHostBroadcastTime || 0)) {
            handleHostUpdate(data);
            window.lastHostBroadcastTime = data.timestamp;
        }
    }
}

function handleParticipantUpdate(data) {
    if (data.type === 'quiz_started') {
        document.getElementById('participant-question-text').textContent = 'Викторина началась! Ожидание первого вопроса...';
        document.getElementById('connection-status').textContent = 'Викторина активна';
    } else if (data.type === 'new_question') {
        document.getElementById('participant-question-text').textContent = data.question.text;
        document.getElementById('participant-timer').textContent = '30';
        
        const answersContainer = document.getElementById('participant-answers');
        answersContainer.innerHTML = '';
        
        data.question.answers.forEach((answer, index) => {
            const button = document.createElement('button');
            button.className = 'answer-btn';
            button.setAttribute('data-answer', String.fromCharCode(65 + index));
            button.textContent = `${String.fromCharCode(65 + index)}) ${answer}`;
            button.onclick = () => selectAnswer(String.fromCharCode(65 + index));
            answersContainer.appendChild(button);
        });
        
        // Запустить таймер для участника
        startParticipantTimer();
    } else if (data.type === 'quiz_ended') {
        document.getElementById('participant-question-text').textContent = 'Викторина завершена! Спасибо за участие!';
        document.getElementById('connection-status').textContent = 'Завершена';
    }
}

function startParticipantTimer() {
    let timeLeft = 30;
    const timerElement = document.getElementById('participant-timer');
    
    if (window.participantTimer) {
        clearInterval(window.participantTimer);
    }
    
    window.participantTimer = setInterval(() => {
        timeLeft--;
        timerElement.textContent = timeLeft;
        
        if (timeLeft <= 10) {
            timerElement.className = 'timer danger';
        } else if (timeLeft <= 20) {
            timerElement.className = 'timer warning';
        }
        
        if (timeLeft <= 0) {
            clearInterval(window.participantTimer);
        }
    }, 1000);
}

function handleHostUpdate(data) {
    if (data.type === 'participant_joined') {
        console.log('Новый участник:', data.participant.name);
    } else if (data.type === 'answer_received') {
        console.log('Получен ответ:', data.answer);
    }
}

// ========== УТИЛИТЫ ==========

function generateId() {
    return Math.random().toString(36).substr(2, 9);
}

// Форматирование телефона
document.getElementById('participant-phone').addEventListener('input', function(e) {
    let value = e.target.value.replace(/\D/g, '');
    if (value.length > 0) {
        if (value[0] !== '7') {
            value = '7' + value;
        }
        if (value.length > 1) {
            value = '+' + value.substring(0, 1) + ' (' + value.substring(1, 4);
        }
        if (value.length > 8) {
            value = value + ') ' + value.substring(8, 11);
        }
        if (value.length > 13) {
            value = value + '-' + value.substring(13, 15);
        }
        if (value.length > 16) {
            value = value + '-' + value.substring(16, 18);
        }
    }
    e.target.value = value;
});
