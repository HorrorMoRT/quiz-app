// Глобальные переменные для ведущего
let currentQuiz = null;
let currentQuestionIndex = 0;
let quizTimer = null;
let participants = new Map();
let participantAnswers = new Map();
let quizState = 'waiting'; // waiting, active, finished

// Инициализация приложения ведущего
document.addEventListener('DOMContentLoaded', function() {
    loadSavedQuizzes();
    initializeHostWebSocket();
    loadQuizSelector();
});

// ========== УПРАВЛЕНИЕ ВИКТОРИНАМИ ==========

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
    
    timerElement.textContent = timeLeft;
    timerElement.className = 'timer';
    
    quizTimer = setInterval(() => {
        timeLeft--;
        timerElement.textContent = timeLeft;
        
        // Изменить цвет таймера при приближении к концу
        if (timeLeft <= 10) {
            timerElement.className = 'timer danger';
        } else if (timeLeft <= 20) {
            timerElement.className = 'timer warning';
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
            if (answer && answer.answer === currentQuiz.questions[questionIndex].correctAnswer) {
                correctAnswers++;
            }
            if (answer) {
                totalTime += answer.timeSpent || 0;
            }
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
    
    if (results.length === 0) {
        resultsList.innerHTML = '<p style="text-align: center; color: #6b7280; padding: 20px;">Нет участников</p>';
        return;
    }
    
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
                <div class="participant-stats">${result.phone} • ${Math.round(result.totalTime)}с</div>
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

// ========== QR-КОД ==========

function showQRCode() {
    const participantUrl = getParticipantUrl();
    document.getElementById('participant-url').textContent = participantUrl;
    
    // Генерируем QR-код
    const qrContainer = document.getElementById('qrcode');
    qrContainer.innerHTML = '';
    
    QRCode.toCanvas(qrContainer, participantUrl, {
        width: 200,
        height: 200,
        color: {
            dark: '#000000',
            light: '#FFFFFF'
        }
    }, function (error) {
        if (error) {
            console.error('Ошибка генерации QR-кода:', error);
            qrContainer.innerHTML = '<p>Ошибка генерации QR-кода</p>';
        }
    });
    
    document.getElementById('qr-modal').style.display = 'block';
}

function hideQRCode() {
    document.getElementById('qr-modal').style.display = 'none';
}

function getParticipantUrl() {
    const currentUrl = window.location.href;
    const baseUrl = currentUrl.replace('host.html', '');
    return baseUrl + 'participant.html';
}

// ========== WEBSOCKET ДЛЯ ВЕДУЩЕГО ==========

function initializeHostWebSocket() {
    setInterval(checkForHostUpdates, 1000);
}

function broadcastToParticipants(data) {
    localStorage.setItem('quizBroadcast', JSON.stringify({
        ...data,
        timestamp: Date.now()
    }));
}

function checkForHostUpdates() {
    const hostBroadcast = localStorage.getItem('hostBroadcast');
    if (hostBroadcast) {
        const data = JSON.parse(hostBroadcast);
        if (data.timestamp > (window.lastHostBroadcastTime || 0)) {
            handleHostUpdate(data);
            window.lastHostBroadcastTime = data.timestamp;
        }
    }
}

function handleHostUpdate(data) {
    if (data.type === 'participant_joined') {
        participants.set(data.participant.id, data.participant);
        console.log('Новый участник:', data.participant.name);
    } else if (data.type === 'answer_received') {
        const answer = data.answer;
        if (!participantAnswers.has(answer.participantId)) {
            participantAnswers.set(answer.participantId, []);
        }
        participantAnswers.get(answer.participantId)[answer.questionIndex] = answer;
        console.log('Получен ответ:', answer);
    }
}

// ========== ЛОКАЛЬНОЕ ХРАНИЛИЩЕ ==========

function getSavedQuizzes() {
    const saved = localStorage.getItem('savedQuizzes');
    return saved ? JSON.parse(saved) : [];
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
                },
                {
                    text: "Какой газ составляет большую часть атмосферы Земли?",
                    answers: ["Кислород", "Азот", "Углекислый газ", "Аргон"],
                    correctAnswer: "B"
                },
                {
                    text: "Сколько дней в високосном году?",
                    answers: ["365", "366", "364", "367"],
                    correctAnswer: "B"
                }
            ],
            createdAt: new Date().toISOString()
        };
        saveQuizToStorage(demoQuiz);
    }
}

function saveQuizToStorage(quiz) {
    const savedQuizzes = getSavedQuizzes();
    savedQuizzes.push(quiz);
    localStorage.setItem('savedQuizzes', JSON.stringify(savedQuizzes));
}

// Закрытие модального окна по клику вне его
document.addEventListener('click', function(event) {
    const modal = document.getElementById('qr-modal');
    if (event.target === modal) {
        hideQRCode();
    }
});
