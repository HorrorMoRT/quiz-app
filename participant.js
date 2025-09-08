// Глобальные переменные для участника
let participantId = null;
let participantData = null;
let currentQuestion = null;
let questionStartTime = null;

// Инициализация приложения участника
document.addEventListener('DOMContentLoaded', function() {
    initializeParticipantWebSocket();
    setupPhoneFormatting();
});

// Настройка форматирования телефона
function setupPhoneFormatting() {
    const phoneInput = document.getElementById('participant-phone');
    
    phoneInput.addEventListener('input', function(e) {
        let value = e.target.value.replace(/\D/g, '');
        
        if (value.length > 0) {
            // Если начинается не с 7, добавляем 7
            if (value[0] !== '7') {
                value = '7' + value;
            }
            
            // Форматируем по мере ввода
            if (value.length >= 1) {
                value = '+' + value.substring(0, 1);
            }
            if (value.length >= 2) {
                value = value.substring(0, 2) + ' (' + value.substring(2, 5);
            }
            if (value.length >= 6) {
                value = value.substring(0, 6) + ') ' + value.substring(6, 9);
            }
            if (value.length >= 10) {
                value = value.substring(0, 11) + '-' + value.substring(11, 13);
            }
            if (value.length >= 12) {
                value = value.substring(0, 14) + '-' + value.substring(14, 16);
            }
        }
        
        e.target.value = value;
    });
    
    phoneInput.addEventListener('keydown', function(e) {
        // Разрешаем только цифры, backspace, delete, стрелки
        if (!/[0-9]/.test(e.key) && !['Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.key)) {
            e.preventDefault();
        }
    });
}

function registerParticipant(event) {
    event.preventDefault();
    
    const name = document.getElementById('participant-name').value.trim();
    const phone = document.getElementById('participant-phone').value.trim();
    
    if (!name || !phone) {
        alert('Пожалуйста, заполните все поля');
        return;
    }
    
    // Проверяем корректность телефона
    const phoneDigits = phone.replace(/\D/g, '');
    if (phoneDigits.length !== 11 || !phoneDigits.startsWith('7')) {
        alert('Пожалуйста, введите корректный номер телефона');
        return;
    }
    
    participantId = generateId();
    participantData = { id: participantId, name, phone };
    
    // Показать интерфейс участника
    document.getElementById('participant-registration').style.display = 'none';
    document.getElementById('participant-quiz').style.display = 'block';
    document.getElementById('participant-display-name').textContent = name;
    document.getElementById('connection-status').textContent = 'Подключен';
    
    // Уведомить ведущего о новом участнике
    broadcastToHost({
        type: 'participant_joined',
        participant: participantData
    });
}

function selectAnswer(answer) {
    if (!currentQuestion || !participantId) return;
    
    const timeSpent = questionStartTime ? (Date.now() - questionStartTime) / 1000 : 0;
    
    const answerData = {
        participantId: participantId,
        questionIndex: currentQuestion.questionIndex,
        answer: answer,
        timeSpent: timeSpent,
        timestamp: Date.now()
    };
    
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

// WebSocket для участников (упрощенная версия через localStorage)
function initializeParticipantWebSocket() {
    setInterval(checkForUpdates, 1000);
}

function broadcastToHost(data) {
    localStorage.setItem('hostBroadcast', JSON.stringify({
        ...data,
        timestamp: Date.now()
    }));
}

function checkForUpdates() {
    const broadcast = localStorage.getItem('quizBroadcast');
    if (broadcast) {
        const data = JSON.parse(broadcast);
        if (data.timestamp > (window.lastBroadcastTime || 0)) {
            handleParticipantUpdate(data);
            window.lastBroadcastTime = data.timestamp;
        }
    }
}

function handleParticipantUpdate(data) {
    if (data.type === 'quiz_started') {
        document.getElementById('participant-question-text').textContent = 'Викторина началась! Ожидание первого вопроса...';
        document.getElementById('connection-status').textContent = 'Викторина активна';
    } else if (data.type === 'new_question') {
        currentQuestion = {
            ...data.question,
            questionIndex: data.questionIndex
        };
        
        document.getElementById('participant-question-text').textContent = data.question.text;
        document.getElementById('participant-timer').textContent = '30';
        document.getElementById('question-number').textContent = `Вопрос ${data.questionNumber} из ${data.totalQuestions}`;
        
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
        questionStartTime = Date.now();
    } else if (data.type === 'quiz_ended') {
        document.getElementById('participant-question-text').textContent = 'Викторина завершена! Спасибо за участие!';
        document.getElementById('connection-status').textContent = 'Завершена';
        currentQuestion = null;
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

// Утилиты
function generateId() {
    return Math.random().toString(36).substr(2, 9);
}
