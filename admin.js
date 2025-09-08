// Инициализация приложения администратора
document.addEventListener('DOMContentLoaded', function() {
    loadQuizList();
});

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
            <div class="quiz-item-info">
                <div class="quiz-item-name">${quiz.title}</div>
                <div class="quiz-item-stats">${quiz.questions.length} вопросов • ${new Date(quiz.createdAt).toLocaleDateString()}</div>
            </div>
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
    
    let hasErrors = false;
    
    questionElements.forEach((questionEl, index) => {
        const textarea = questionEl.querySelector('textarea');
        const inputs = questionEl.querySelectorAll('.answer-editor input');
        const select = questionEl.querySelector('select');
        
        if (!textarea.value.trim() || !select.value) {
            alert(`Заполните все поля вопроса ${index + 1}`);
            hasErrors = true;
            return;
        }
        
        const answers = Array.from(inputs).map(input => input.value.trim());
        if (answers.some(answer => !answer)) {
            alert(`Заполните все варианты ответов в вопросе ${index + 1}`);
            hasErrors = true;
            return;
        }
        
        questions.push({
            text: textarea.value.trim(),
            answers: answers,
            correctAnswer: select.value
        });
    });
    
    if (hasErrors) return;
    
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
